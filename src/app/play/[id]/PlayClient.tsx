"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { GAMES, INTENSITY, kcalFor, starsFor, type Diff, type GameMeta } from "@/games/catalog";
import { LOADERS } from "@/games/loaders";
import { GameArt, IntensityBars } from "@/components/GameArt";
import { useSession } from "@/lib/auth-client";
import { audio } from "@/lib/engine/audio";
import { STATIC } from "@/lib/site";
import { GameRunner, type Phase, type RoundResult } from "@/lib/engine/runner";
import { TRIAL_ROUNDS, progress, settings, trial, useStore } from "@/lib/local";
import { currentDelegate, getPoseLandmarker, progressStore } from "@/lib/vision/loader";
import { VisionLoop, mediapipeDetect, openCamera } from "@/lib/vision/loop";
import { getMoveNet } from "@/lib/vision/movenet";

type View =
  | { kind: "setup" }
  | { kind: "loading"; step: string }
  | { kind: "error"; title: string; detail: string }
  | { kind: "playing" }
  | { kind: "results"; result: RoundResult; stars: number[]; kcal: number; prev: number; saved: "no" | "saving" | "yes" | "error" };

/** Rounds with more players than this use the single-pass multi-person tracker (MoveNet). */
const MEDIAPIPE_MAX_PLAYERS = 2;

const DIFFS: { d: Diff; label: string; hint: string }[] = [
  { d: "easy", label: "Warm-up", hint: "Slower, more forgiving" },
  { d: "medium", label: "Standard", hint: "The intended workout" },
  { d: "hard", label: "Pro", hint: "Faster, stricter form" },
];

export function PlayClient({ meta }: { meta: GameMeta }) {
  const q = useSearchParams();
  const s = useStore(settings);
  const session = useSession();
  const used = useStore(trial).used;
  const best = useStore(progress).best[meta.id] ?? 0;
  const [diff, setDiff] = useState<Diff>("medium");
  const [players, setPlayers] = useState(1);
  const [demo, setDemo] = useState(q.get("demo") === "1");
  const [view, setView] = useState<View>({ kind: "setup" });
  const [phase, setPhase] = useState<Phase>("ready");
  const [slow, setSlow] = useState(false);
  const [tracker, setTracker] = useState("");
  const dl = useSyncExternalStore(progressStore.subscribe, progressStore.get, () => null);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const runnerRef = useRef<GameRunner | null>(null);
  const visionRef = useRef<VisionLoop | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // Bumped by every start/teardown; an async start() that finds it changed has been superseded and bails out.
  const genRef = useRef(0);

  const teardown = useCallback(() => {
    genRef.current++;
    runnerRef.current?.dispose(); runnerRef.current = null;
    visionRef.current?.stop(); visionRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
  }, []);
  useEffect(() => teardown, [teardown]);

  const signedIn = !!session.data;
  const kg = (session.data?.user.weightKg as number | undefined) ?? s.weightKg;
  const trialOver = !STATIC && !signedIn && !demo && used >= TRIAL_ROUNDS;
  const locked = !STATIC && !signedIn && used >= TRIAL_ROUNDS; // demo rounds stay free

  const finish = useCallback(async (r: RoundResult) => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    // Round over: release the camera and the detector; "Play again" reopens them.
    visionRef.current?.stop(); visionRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
    const stars = r.scores.map((sc) => starsFor(meta, diff, sc));
    const top = Math.max(...r.scores);
    const prev = progress.get().best[meta.id] ?? 0;
    if (!demo) {
      progress.set((p) => ({ best: { ...p.best, [meta.id]: Math.max(prev, top) }, stars: { ...p.stars, [meta.id]: Math.max(p.stars[meta.id] ?? 0, ...stars) }, rounds: p.rounds + 1 }));
      if (!signedIn && !STATIC) trial.set((t) => ({ used: t.used + 1 }));
    }
    const save = !demo && signedIn;
    setView({ kind: "results", result: r, stars, kcal: kcalFor(meta, r.secs, kg), prev: demo ? Infinity : prev, saved: save ? "saving" : "no" });
    if (!save) return;
    const res = await fetch("/api/v1/rounds", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ gameId: meta.id, diff, players, score: top, secs: r.secs }),
    }).catch(() => null);
    setView((v) => (v.kind === "results" ? { ...v, saved: res?.ok ? "yes" : "error" } : v));
  }, [meta, diff, demo, players, signedIn, kg]);

  const start = useCallback(async () => {
    teardown();
    const gen = genRef.current;
    const stale = () => gen !== genRef.current;
    audio.unlock(); audio.enabled = s.sfx; audio.voice = s.voice;
    setSlow(false); setPhase("ready");
    let vision: VisionLoop | null = null;
    const video = videoRef.current!;
    try {
      if (!demo) {
        setView({ kind: "loading", step: "Requesting camera" });
        const stream = await openCamera();
        if (stale()) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        video.srcObject = stream;
        await video.play();
        if (players > MEDIAPIPE_MAX_PLAYERS) {
          setView({ kind: "loading", step: "Loading the multi-player tracker" });
          const mn = await getMoveNet();
          if (stale()) return;
          vision = new VisionLoop(video, (v) => mn.detect(v, players));
          setTracker(`${mn.backend} · MoveNet`);
        } else {
          setView({ kind: "loading", step: "Loading the motion model" });
          const pose = await getPoseLandmarker(s.poseModel, players);
          if (stale()) return;
          vision = new VisionLoop(video, mediapipeDetect(pose));
          setTracker(`${currentDelegate() ?? "…"} · ${s.poseModel}`);
        }
        vision.start();
        visionRef.current = vision;
      }
      setView({ kind: "loading", step: "Loading game" });
      const mod = (await LOADERS[meta.id]()).default;
      if (stale()) return;
      setView({ kind: "playing" });
      await new Promise((r) => requestAnimationFrame(r)); // let the canvas mount and size
      if (stale()) return;
      const runner = new GameRunner({
        canvas: canvasRef.current!, video: demo ? null : video, vision, meta, module: mod, diff, players, demo,
        showSkeleton: s.skeleton, seed: Math.floor(Math.random() * 1e9), onPhase: setPhase, onFinish: finish,
      });
      runnerRef.current = runner;
      runner.start();
    } catch (e) {
      if (stale()) return;
      teardown();
      const err = e as DOMException & { status?: number };
      if (err.name === "NoMediaDevices") setView({ kind: "error", title: "Camera unavailable here", detail: "Browsers only allow the camera on HTTPS pages (or localhost). Open the secure address, or watch the demo instead." });
      else if (err.name === "NotAllowedError") setView({ kind: "error", title: "Camera access blocked", detail: "Allow the camera from the address bar, then try again. Video is processed on this device and never uploaded." });
      else if (err.name === "NotFoundError" || err.name === "OverconstrainedError") setView({ kind: "error", title: "No camera found", detail: "Connect a webcam, or watch the demo instead." });
      else if (err.status === 404) setView({ kind: "error", title: "Motion model missing", detail: "The model files aren't on the server. Run `npm run setup` in the project folder, then reload." });
      else setView({ kind: "error", title: "Couldn't start", detail: `Try the latest Chrome, Edge or Safari. (${err.message ?? String(e)})` });
    }
  }, [demo, diff, finish, meta, players, s, teardown]);

  // Slow-device hint: suggest the lite model when tracking can't keep up.
  useEffect(() => {
    if (view.kind !== "playing" || demo || s.poseModel === "lite" || players > MEDIAPIPE_MAX_PLAYERS) return;
    const t = setTimeout(() => { const f = visionRef.current?.fps ?? 30; if (f > 0 && f < 12) setSlow(true); }, 4000);
    return () => clearTimeout(t);
  }, [view.kind, demo, s.poseModel, players]);

  const quit = () => { teardown(); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); setView({ kind: "setup" }); };
  const fullscreen = () => { const el = stageRef.current; if (!el) return; if (document.fullscreenElement) void document.exitFullscreen(); else void el.requestFullscreen().catch(() => {}); };
  const pct = dl && dl.total ? Math.round((dl.loaded / dl.total) * 100) : null;
  const active = view.kind === "playing" || view.kind === "results";
  const next = GAMES[(GAMES.findIndex((g) => g.id === meta.id) + 1) % GAMES.length];

  return (
    <div className="relative">
      {/* Visually hidden, not display:none: some browsers stop decoding frames for undisplayed video. */}
      <video ref={videoRef} className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0" playsInline muted aria-hidden />

      {/* Stage: always mounted so the runner can size the canvas; hidden until active. */}
      <div ref={stageRef} className={`relative mx-auto aspect-video w-full max-w-[min(100%,calc((100dvh-6rem)*16/9))] overflow-hidden rounded-3xl border border-line bg-black [&:fullscreen]:max-w-none [&:fullscreen]:rounded-none [&:fullscreen]:border-0 ${active ? "" : "hidden"}`}>
        <canvas ref={canvasRef} className="h-full w-full" />
        {view.kind === "playing" && (
          <div className="absolute right-4 top-4 flex gap-2">
            {!demo && <span className="chip !bg-black/60 !text-fg">{tracker}</span>}
            {demo && <span className="chip !border-lime/50 !bg-black/60 !text-lime">DEMO</span>}
            <button className="chip !bg-black/60 !text-fg hover:!bg-white/20" onClick={fullscreen}>⛶ Fullscreen</button>
            <button className="chip !bg-black/60 !text-fg hover:!bg-white/20" onClick={quit}>✕ End</button>
          </div>
        )}
        {slow && view.kind === "playing" && (
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-line bg-panel/95 px-4 py-2.5 text-sm">
            Tracking is lagging on this device.
            <button className="font-semibold text-lime underline" onClick={() => { settings.set({ poseModel: "lite" }); setSlow(false); }}>Use the fast model</button>
            <span className="text-mute">(next round)</span>
          </div>
        )}
        {phase === "ready" && view.kind === "playing" && !demo && (
          <p className="absolute bottom-5 w-full text-center text-sm text-fg/70">Waiting for {players === 1 ? "you" : players === 2 ? "both players" : `all ${players} players`} to step into frame…</p>
        )}
        {view.kind === "results" && <Results meta={meta} view={view} diff={diff} demo={demo} signedIn={signedIn} used={used} locked={locked && !demo} kg={kg} next={next} onAgain={start} onSetup={quit} />}
      </div>

      {!active && (
        <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_1.1fr]">
          <div className="overflow-hidden rounded-3xl border border-line bg-panel">
            <GameArt g={meta} className="aspect-video w-full" />
            <div className="p-6">
              <h1 className="font-display text-4xl font-bold">{meta.name}</h1>
              <p className="mt-2 text-mute">{meta.short}</p>
              <ol className="mt-5 space-y-2 text-sm">
                {meta.steps.map((st, i) => (
                  <li key={st} className="flex gap-3"><span className="font-display font-bold" style={{ color: meta.accent[0] }}>0{i + 1}</span>{st}</li>
                ))}
              </ol>
              <div className="mt-5 flex flex-wrap gap-4 text-xs text-mute">
                <span className="flex items-center gap-1.5"><IntensityBars level={meta.intensity} color={meta.accent[0]} />{INTENSITY[meta.intensity]}</span>
                <span>{meta.duration}s</span><span>~{kcalFor(meta, meta.duration, kg)} kcal</span>
                {best > 0 && <span className="text-fg">Your best: <b>{best}</b> {meta.unit}</span>}
              </div>
            </div>
          </div>

          <div className="card">
            {view.kind === "setup" && (
              <>
                <h2 className="eyebrow">Difficulty</h2>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {DIFFS.map((x) => (
                    <button key={x.d} aria-pressed={diff === x.d} onClick={() => setDiff(x.d)}
                      className={`rounded-2xl border p-3 text-left transition ${diff === x.d ? "border-lime bg-lime/10" : "border-line hover:border-white/20"}`}>
                      <p className="font-display font-bold">{x.label}</p><p className="mt-0.5 text-xs text-mute">{x.hint}</p>
                    </button>
                  ))}
                </div>
                {meta.duo && (
                  <>
                    <h2 className="eyebrow mt-6">Players</h2>
                    <div className="seg mt-3">
                      {[1, 2, 3, 4].map((n) => <button key={n} aria-pressed={players === n} onClick={() => setPlayers(n)} className={`seg-item ${players === n ? "!bg-white !text-black" : ""}`}>{n === 1 ? "Solo" : `${n}P`}</button>)}
                    </div>
                    {players > MEDIAPIPE_MAX_PLAYERS && (
                      <p className="mt-2 text-xs text-mute">
                        {players} players use the multi-person tracker (MoveNet, about 26 MB to download the first time). Stand side by side, one per lane, about 3 m back.
                      </p>
                    )}
                  </>
                )}
                <label className="mt-6 flex cursor-pointer items-center justify-between rounded-2xl border border-line p-4">
                  <span><span className="font-semibold">Demo mode</span><span className="block text-xs text-mute">Watch the AI play a round. No camera needed.</span></span>
                  <Toggle on={demo} set={setDemo} />
                </label>
                <details className="mt-3 rounded-2xl border border-line p-4 text-sm [&_summary]:cursor-pointer">
                  <summary className="font-semibold">Settings</summary>
                  <div className="mt-4 space-y-3">
                    <label className="flex items-center justify-between gap-4">Motion model
                      <select className="rounded-lg border border-line bg-panel-2 px-2 py-1.5" value={s.poseModel} onChange={(e) => settings.set({ poseModel: e.target.value as typeof s.poseModel })}>
                        <option value="lite">Fast · lite 5.8 MB</option><option value="full">Balanced · full 9.4 MB</option><option value="heavy">Precise · heavy 30.7 MB</option>
                      </select>
                    </label>
                    {!signedIn && (
                      <label className="flex items-center justify-between gap-4">Body weight (for kcal)
                        <span className="flex items-center gap-2"><input type="number" min={30} max={250} value={s.weightKg} onChange={(e) => settings.set({ weightKg: Number(e.target.value) || 70 })} className="w-20 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-right" /> kg</span>
                      </label>
                    )}
                    {([["sfx", "Sound effects"], ["voice", "Voice coach"], ["skeleton", "Skeleton overlay on camera"]] as const).map(([k, l]) => (
                      <label key={k} className="flex items-center justify-between">{l}<Toggle on={s[k]} set={(v) => settings.set({ [k]: v })} /></label>
                    ))}
                  </div>
                </details>
                {trialOver ? (
                  <div className="mt-6 rounded-2xl border border-lime/30 bg-lime/5 p-5">
                    <p className="font-display text-lg font-bold">You&apos;ve used your {TRIAL_ROUNDS} free rounds</p>
                    <p className="mt-1 text-sm text-mute">Create a free account to keep playing and track streaks, personal bests and calories.</p>
                    <Link href={`/login?mode=up&next=/play/${meta.id}`} className="btn-primary mt-4">Create free account</Link>
                  </div>
                ) : (
                  <button className="btn-primary mt-6 w-full !py-4 text-base" onClick={start}>{demo ? "Start demo" : "Start: enable camera"}</button>
                )}
                <p className="mt-3 text-center text-xs text-mute">
                  {meta.framing === "full" ? "Stand 2–3 m back, head to toe in frame." : "Stand ~1.5 m back, waist up in frame."}{" "}
                  <Link href="/check" className="underline hover:text-fg">Run the setup check</Link>
                </p>
              </>
            )}
            {view.kind === "loading" && (
              <div className="grid min-h-80 place-items-center text-center">
                <div>
                  <div className="mx-auto h-12 w-12 animate-spin rounded-full border-2 border-white/10 border-t-lime" />
                  <p className="mt-5 font-semibold">{view.step}…</p>
                  {pct !== null && (
                    <div className="mx-auto mt-4 h-1.5 w-64 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full bg-lime transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                  <p className="mt-3 text-xs text-mute">The model is cached after the first download.</p>
                  <button className="btn-ghost mt-5 !py-2" onClick={quit}>Cancel</button>
                </div>
              </div>
            )}
            {view.kind === "error" && (
              <div className="rounded-2xl border border-red/30 bg-red/5 p-5">
                <p className="font-display text-lg font-bold text-red">{view.title}</p>
                <p className="mt-1 text-sm text-fg/80">{view.detail}</p>
                <div className="mt-4 flex gap-2">
                  <button className="btn-primary" onClick={start}>Try again</button>
                  <button className="btn-ghost" onClick={() => { setDemo(true); setView({ kind: "setup" }); }}>Use demo mode</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Toggle({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-lime" : "bg-white/15"}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px] !bg-black" : "left-0.5"}`} />
    </button>
  );
}

function Results({ meta, view, diff, demo, signedIn, used, locked, kg, next, onAgain, onSetup }: {
  meta: GameMeta; view: Extract<View, { kind: "results" }>; diff: Diff; demo: boolean; signedIn: boolean; used: number; locked: boolean; kg: number;
  next: GameMeta; onAgain: () => void; onSetup: () => void;
}) {
  const r = view.result, duo = r.scores.length > 1, top = Math.max(...r.scores);
  // -1 = tie for first place.
  const winner = !duo ? 0 : r.scores.filter((x) => x === top).length > 1 ? -1 : r.scores.indexOf(top);
  const pb = !demo && Math.max(...r.scores) > view.prev && view.prev !== Infinity;
  return (
    <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-bg/80 p-4 backdrop-blur-md">
      <div className="w-full max-w-2xl animate-rise rounded-3xl border border-line bg-panel p-6 md:p-8">
        <div className="flex items-center justify-between">
          <p className="eyebrow">{meta.name} · {DIFFS.find((d) => d.d === diff)?.label}</p>
          {pb && <span className="chip !border-lime !bg-lime !font-bold !text-black">NEW PERSONAL BEST</span>}
          {demo && <span className="chip">Demo round</span>}
        </div>
        <h2 className="mt-2 font-display text-3xl font-bold">{duo ? (winner < 0 ? (r.scores.length > 2 ? "Tie for first." : "Dead heat.") : `Player ${winner + 1} takes it.`) : view.stars[0] === 3 ? "Flawless." : view.stars[0] >= 2 ? "Strong round." : "Round complete."}</h2>

        <div className={`mt-6 grid gap-4 ${duo ? "sm:grid-cols-2" : ""}`}>
          {r.scores.map((sc, i) => (
            <div key={i} className={`rounded-2xl border p-5 ${duo && winner === i ? "border-lime/60" : "border-line"} bg-panel-2`}>
              {duo && <p className="text-xs font-semibold uppercase tracking-wider text-mute">Player {i + 1}</p>}
              <div className="flex items-end justify-between gap-4">
                <p className="font-display text-6xl font-bold tabular-nums">{sc}<span className="ml-2 text-lg font-medium text-mute">{meta.unit}</span></p>
                <p className="pb-2 text-2xl tracking-widest">
                  {[0, 1, 2].map((k) => <span key={k} className={k < view.stars[i] ? "text-lime drop-shadow-[0_0_8px_var(--color-lime)]" : "text-white/15"}>★</span>)}
                </p>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                {Object.entries(r.stats[i] ?? {}).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2 border-b border-line pb-1.5"><dt className="text-mute">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>
                ))}
              </dl>
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <Stat k="Active time" v={`${r.secs}s`} />
          <Stat k="Est. burn" v={`${view.kcal} kcal`} sub={`at ${kg} kg`} />
          <Stat k="Next star" v={nextStar(meta, diff, Math.max(...r.scores))} />
        </div>

        <p className="mt-4 text-center text-xs text-mute">
          {view.saved === "saving" && "Saving to your account…"}
          {view.saved === "yes" && <span className="text-lime">✓ Saved. Streak and leaderboards updated</span>}
          {view.saved === "error" && <span className="text-red">Couldn&apos;t save this round.</span>}
          {view.saved === "no" && !demo && !signedIn && STATIC && <>Saved in this browser. Accounts and leaderboards need the server build.</>}
          {view.saved === "no" && !demo && !signedIn && !STATIC && <>Guest mode: {Math.max(0, TRIAL_ROUNDS - used)} free round(s) left. <Link href="/login?mode=up" className="text-lime underline">Sign up</Link> to save progress.</>}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button className="btn-primary !px-7" onClick={onAgain} disabled={locked}>Play again</button>
          <Link className="btn-ghost" href={`/play/${next.id}`}>Next: {next.name} →</Link>
          <button className="btn-ghost" onClick={onSetup}>Settings</button>
        </div>
      </div>
    </div>
  );
}

function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-panel-2 p-3">
      <p className="text-[11px] uppercase tracking-wider text-mute">{k}</p>
      <p className="mt-1 font-display text-lg font-bold">{v}</p>
      {sub && <p className="text-[11px] text-mute">{sub}</p>}
    </div>
  );
}

function nextStar(meta: GameMeta, diff: Diff, score: number) {
  const t = meta.stars[diff].find((x) => x > score);
  return t ? `${t - score} ${meta.unit} to go` : "Maxed ★★★";
}
