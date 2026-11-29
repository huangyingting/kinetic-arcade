"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { starsFor, type Diff, type GameMeta } from "@/games/catalog";
import { LOADERS } from "@/games/loaders";
import { authClient } from "@/lib/auth-client";
import { audio } from "@/lib/engine/audio";
import { GameRunner, type Phase, type RoundResult } from "@/lib/engine/runner";
import { TRIAL_ROUNDS, progress, settings, trial, useStore } from "@/lib/local";
import { currentDelegate, getPoseLandmarker, progressStore } from "@/lib/vision/loader";
import { VisionLoop, openCamera } from "@/lib/vision/loop";

type View =
  | { kind: "setup" }
  | { kind: "loading"; step: string }
  | { kind: "error"; title: string; detail: string }
  | { kind: "playing" }
  | { kind: "results"; result: RoundResult; stars: number[]; saved: "no" | "saving" | "yes" | "error"; best: boolean };

export function PlayClient({ meta }: { meta: GameMeta }) {
  const q = useSearchParams();
  const s = useStore(settings);
  const session = authClient.useSession();
  const used = useStore(trial).used;
  const [diff, setDiff] = useState<Diff>("medium");
  const [players, setPlayers] = useState(1);
  const [demo, setDemo] = useState(q.get("demo") === "1");
  const [view, setView] = useState<View>({ kind: "setup" });
  const [phase, setPhase] = useState<Phase>("ready");
  const [slow, setSlow] = useState(false);
  const dl = useSyncExternalStore(progressStore.subscribe, progressStore.get, () => null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const runnerRef = useRef<GameRunner | null>(null);
  const visionRef = useRef<VisionLoop | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const teardown = useCallback(() => {
    runnerRef.current?.dispose(); runnerRef.current = null;
    visionRef.current?.stop(); visionRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
  }, []);
  useEffect(() => teardown, [teardown]);

  const signedIn = !!session.data;
  const trialOver = !signedIn && !demo && used >= TRIAL_ROUNDS;

  const finish = useCallback(async (r: RoundResult) => {
    const stars = r.scores.map((sc) => starsFor(meta, diff, sc));
    const top = Math.max(...r.scores);
    const prev = progress.get().best[meta.id] ?? 0;
    const best = !demo && top > prev;
    if (!demo) {
      progress.set((p) => ({ best: { ...p.best, [meta.id]: Math.max(prev, top) }, stars: { ...p.stars, [meta.id]: Math.max(p.stars[meta.id] ?? 0, ...stars) }, rounds: p.rounds + 1 }));
      if (!signedIn) trial.set((t) => ({ used: t.used + 1 }));
    }
    const save = !demo && signedIn;
    setView({ kind: "results", result: r, stars, saved: save ? "saving" : "no", best });
    if (!save) return;
    const res = await fetch("/api/v1/rounds", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ gameId: meta.id, diff, players, score: top, secs: r.secs }),
    }).catch(() => null);
    setView((v) => (v.kind === "results" ? { ...v, saved: res?.ok ? "yes" : "error" } : v));
  }, [meta, diff, demo, players, signedIn]);

  const start = useCallback(async () => {
    teardown();
    audio.unlock(); audio.enabled = s.sfx; audio.voice = s.voice;
    setSlow(false);
    let vision: VisionLoop | null = null;
    const video = videoRef.current!;
    try {
      if (!demo) {
        setView({ kind: "loading", step: "Asking for the camera…" });
        const stream = await openCamera();
        streamRef.current = stream;
        video.srcObject = stream;
        await video.play();
        setView({ kind: "loading", step: "Loading the movement model…" });
        const pose = await getPoseLandmarker(s.poseModel, players);
        vision = new VisionLoop(video, pose);
        vision.start();
        visionRef.current = vision;
      }
      setView({ kind: "loading", step: "Loading the game…" });
      const mod = (await LOADERS[meta.id]()).default;
      setView({ kind: "playing" });
      await new Promise((r) => requestAnimationFrame(r)); // let the canvas mount and size
      const runner = new GameRunner({
        canvas: canvasRef.current!, video: demo ? null : video, vision, meta, module: mod, diff, players, demo,
        showSkeleton: s.skeleton, seed: Math.floor(Math.random() * 1e9), onPhase: setPhase, onFinish: finish,
      });
      runnerRef.current = runner;
      runner.start();
    } catch (e) {
      teardown();
      const err = e as DOMException & { status?: number };
      if (err.name === "NotAllowedError") setView({ kind: "error", title: "Camera blocked", detail: "Allow camera access in the address bar, then try again. Images never leave this computer." });
      else if (err.name === "NotFoundError" || err.name === "OverconstrainedError") setView({ kind: "error", title: "No camera found", detail: "Plug in a webcam, or watch the demo instead." });
      else if (err.status === 404) setView({ kind: "error", title: "Movement model missing", detail: "The model files aren't on the server. Run `npm run setup` in the project folder, then reload." });
      else setView({ kind: "error", title: "Couldn't start", detail: `Try the latest Chrome or Edge. (${err.message ?? String(e)})` });
    }
  }, [demo, diff, finish, meta, players, s, teardown]);

  // Slow-device hint (the original suggests the lighter model when tracking lags).
  useEffect(() => {
    if (view.kind !== "playing" || demo || s.poseModel === "lite") return;
    const t = setTimeout(() => { const f = visionRef.current?.fps ?? 30; if (f > 0 && f < 12) setSlow(true); }, 4000);
    return () => clearTimeout(t);
  }, [view.kind, demo, s.poseModel]);

  const pct = dl && dl.total ? Math.round((dl.loaded / dl.total) * 100) : null;
  const choice = (on: boolean) => `rounded-full px-4 py-2 font-bold ring-1 ${on ? "bg-ink text-white ring-ink" : "bg-white ring-ink/10"}`;

  return (
    <div className="relative">
      <video ref={videoRef} className="hidden" playsInline muted />
      {(() => { const active = view.kind === "playing" || view.kind === "results"; return (<>
        <div className={`relative mx-auto aspect-video ${active ? "" : "hidden"} w-full max-w-[min(100%,calc((100dvh-5rem)*16/9))] overflow-hidden rounded-3xl bg-ink`}>
          <canvas ref={canvasRef} className="h-full w-full" />
          {view.kind === "playing" && (
            <div className="absolute right-3 top-3 flex gap-2">
              {!demo && <span className="rounded-full bg-black/50 px-3 py-1 text-xs font-bold text-white">{currentDelegate() ?? "…"} · {s.poseModel}</span>}
              {demo && <span className="rounded-full bg-brand px-3 py-1 text-xs font-bold text-white">DEMO</span>}
              <button className="rounded-full bg-black/50 px-3 py-1 text-xs font-bold text-white" onClick={() => { teardown(); setView({ kind: "setup" }); }}>✕ Quit</button>
            </div>
          )}
          {slow && view.kind === "playing" && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-2xl bg-white px-4 py-2 text-sm font-bold shadow">
              This computer is a bit slow, so movement lags.{" "}
              <button className="text-brand underline" onClick={() => { settings.set({ poseModel: "lite" }); setSlow(false); }}>Use the fast model</button> (applies next round)
            </div>
          )}
          {phase === "ready" && view.kind === "playing" && !demo && (
            <p className="absolute bottom-4 w-full text-center text-sm font-bold text-white/80">Waiting for {players > 1 ? "both players" : "you"} to step into view…</p>
          )}
          {view.kind === "results" && (
            <div className="absolute inset-0 grid place-items-center bg-ink/70 p-6">
              <div className="card w-full max-w-lg text-center">
                <h2 className="text-3xl font-black">{view.best ? "New best! 🎉" : "Round over!"}</h2>
                <div className={`mt-4 grid gap-4 ${view.result.scores.length > 1 ? "grid-cols-2" : ""}`}>
                  {view.result.scores.map((sc, i) => (
                    <div key={i}>
                      {view.result.scores.length > 1 && <p className="font-bold text-ink/50">Player {i + 1}</p>}
                      <p className="text-4xl">{[0, 1, 2].map((k) => (k < view.stars[i] ? "⭐" : "☆")).join("")}</p>
                      <p className="text-4xl font-black">{sc} <span className="text-lg text-ink/50">{meta.unit}</span></p>
                      <dl className="mt-2 text-sm text-ink/70">
                        {Object.entries(view.result.stats[i] ?? {}).map(([k, v]) => <div key={k} className="flex justify-between"><dt>{k}</dt><dd className="font-bold">{v}</dd></div>)}
                      </dl>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs text-ink/50">
                  {view.saved === "saving" && "Saving to your account…"}
                  {view.saved === "yes" && "✓ Saved to your account and the leaderboard"}
                  {view.saved === "error" && "Couldn't save this round."}
                  {view.saved === "no" && !demo && !signedIn && `Free trial: ${Math.max(0, TRIAL_ROUNDS - used)} round(s) left. Sign in to save scores.`}
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  <button className="btn-primary" onClick={start} disabled={!signedIn && !demo && used >= TRIAL_ROUNDS}>Play again</button>
                  <button className="btn-ghost" onClick={() => { teardown(); setView({ kind: "setup" }); }}>Change settings</button>
                </div>
              </div>
            </div>
          )}
        </div>
        {!active && (
        <div className="card mx-auto max-w-xl">
          <h1 className="text-3xl font-black">{meta.emoji} {meta.name}</h1>
          <p className="mt-1 text-ink/70">{meta.short}</p>
          {view.kind === "setup" && (
            <>
              <h2 className="mt-6 font-black">Difficulty</h2>
              <div className="mt-2 flex gap-2">
                {(["easy", "medium", "hard"] as Diff[]).map((d) => <button key={d} className={choice(diff === d)} onClick={() => setDiff(d)}>{d[0].toUpperCase() + d.slice(1)}</button>)}
              </div>
              {meta.duo && (
                <>
                  <h2 className="mt-5 font-black">Players</h2>
                  <div className="mt-2 flex gap-2">
                    {[1, 2].map((n) => <button key={n} className={choice(players === n)} onClick={() => setPlayers(n)}>{n === 1 ? "1 player" : `2 players (${meta.duo})`}</button>)}
                  </div>
                </>
              )}
              <label className="mt-5 flex items-center gap-2 font-bold">
                <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} className="h-5 w-5 accent-brand" />
                Demo mode (a cartoon kid plays, no camera needed)
              </label>
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer font-bold text-ink/60">Settings</summary>
                <div className="mt-3 space-y-2">
                  <label className="flex items-center justify-between">Movement model
                    <select className="rounded-lg bg-paper px-2 py-1 ring-1 ring-ink/10" value={s.poseModel} onChange={(e) => settings.set({ poseModel: e.target.value as typeof s.poseModel })}>
                      <option value="lite">Fast (lite, 5.8 MB)</option><option value="full">Standard (full, 9.4 MB)</option><option value="heavy">Precise (heavy, 30.7 MB)</option>
                    </select>
                  </label>
                  {([["sfx", "Sound effects"], ["voice", "Voice prompts"], ["skeleton", "Show skeleton over camera"]] as const).map(([k, l]) => (
                    <label key={k} className="flex items-center justify-between">{l}<input type="checkbox" className="h-4 w-4 accent-brand" checked={s[k]} onChange={(e) => settings.set({ [k]: e.target.checked })} /></label>
                  ))}
                </div>
              </details>
              {trialOver ? (
                <div className="mt-6 rounded-2xl bg-brand/10 p-4">
                  <p className="font-bold">You&apos;ve used your {TRIAL_ROUNDS} free rounds on this device.</p>
                  <p className="text-sm text-ink/70">A grown-up can create a free account to keep playing and save scores.</p>
                  <Link href={`/login?next=/play/${meta.id}`} className="btn-primary mt-3">Sign in or sign up</Link>
                </div>
              ) : (
                <button className="btn-primary mt-6 w-full text-lg" onClick={start}>{demo ? "Start demo" : "Start: turn on camera"}</button>
              )}
              <p className="mt-3 text-center text-xs text-ink/50">
                {meta.framing === "full" ? "Stand 2–3 m back, head to toe in view." : "Stand about 1.5 m back, waist up in view."} First time? <Link href="/check" className="underline">Run the device check</Link>
              </p>
            </>
          )}
          {view.kind === "loading" && (
            <div className="mt-8 text-center">
              <p className="font-bold">{view.step}</p>
              {pct !== null && (
                <div className="mx-auto mt-3 h-3 w-64 overflow-hidden rounded-full bg-ink/10">
                  <div className="h-full bg-brand transition-all" style={{ width: `${pct}%` }} />
                </div>
              )}
              <p className="mt-2 text-xs text-ink/50">After the first download this computer can play offline.</p>
            </div>
          )}
          {view.kind === "error" && (
            <div className="mt-6 rounded-2xl bg-red-50 p-4">
              <p className="font-black text-red-700">{view.title}</p>
              <p className="text-sm text-red-900/80">{view.detail}</p>
              <div className="mt-3 flex gap-2">
                <button className="btn-primary" onClick={start}>Try again</button>
                <button className="btn-ghost" onClick={() => { setDemo(true); setView({ kind: "setup" }); }}>Use demo mode</button>
              </div>
            </div>
          )}
        </div>
        )}
      </>); })()}
    </div>
  );
}
