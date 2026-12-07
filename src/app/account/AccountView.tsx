"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GAMES, getGame } from "@/games/catalog";
import { GameArt } from "@/components/GameArt";
import { authClient, useSession } from "@/lib/auth-client";

interface Round { id: string; gameId: string; diff: string; score: number; stars: number; secs: number; kcal: number; createdAt: string }
interface Report { id: string; body: string; createdAt: string }
interface Day { date: string; minutes: number; kcal: number; rounds: number }
interface Summary {
  totals: { rounds: number; minutes: number; kcal: number; streak: number; activeDays: number };
  days: Day[]; bests: Record<string, { score: number; diff: string; at: string }>; rounds: Round[]; reports: Report[]; weightKg: number;
}

const REPORT_ERRORS: Record<string, string> = {
  AI_OFF: "The AI coach isn't configured on this server (set AI_API_KEY, or AI_BASE_URL for a local model).",
  REPORT_TOO_FEW: "Play at least 3 rounds in the last two weeks first.",
  REPORT_COOLDOWN: "You just got a review. Try again in a few minutes.",
  REPORT_FAILED: "The coach couldn't write a review right now. Try again in a moment.",
};

export function AccountView() {
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const [data, setData] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (session) fetch(`/api/v1/me/summary?tz=${new Date().getTimezoneOffset()}`).then((r) => r.json()).then(setData);
  }, [session]);

  if (isPending) return <div className="card h-96 animate-pulse" />;
  if (!session) return (
    <div className="card mx-auto max-w-md text-center">
      <p className="font-display text-2xl font-bold">You&apos;re not signed in</p>
      <p className="mt-2 text-mute">Sign in to see your streak, calories and personal bests.</p>
      <Link className="btn-primary mt-6" href="/login?next=/account">Sign in</Link>
    </div>
  );

  const t = data?.totals;
  const week = data?.days.slice(-7) ?? [];
  const weekKcal = week.reduce((a, d) => a + d.kcal, 0), weekMin = Math.round(week.reduce((a, d) => a + d.minutes, 0));

  async function coach() {
    setBusy(true); setMsg(null);
    const res = await fetch("/api/v1/me/reports", { method: "POST" });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setMsg(REPORT_ERRORS[j.code] ?? j.code);
    setData((d) => d && { ...d, reports: [j, ...d.reports] });
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Dashboard</p>
          <h1 className="mt-2 font-display text-4xl font-bold md:text-5xl">Welcome back, {session.user.name}</h1>
          <p className="mt-1 text-sm text-mute">{session.user.email}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/games" className="btn-primary">Start a workout</Link>
          <button className="btn-ghost" onClick={async () => { await authClient.signOut(); router.push("/"); router.refresh(); }}>Sign out</button>
        </div>
      </div>

      {/* Headline tiles */}
      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Day streak" value={t ? `${t.streak}` : "–"} unit={t?.streak === 1 ? "day" : "days"} hint={t?.streak ? "Play today to keep it going" : "Play a round to start one"} accent />
        <Tile label="This week" value={data ? weekKcal.toLocaleString() : "–"} unit="kcal" hint={`${weekMin} active min`} />
        <Tile label="All time" value={t ? t.kcal.toLocaleString() : "–"} unit="kcal" hint={t ? `${t.minutes} min · ${t.rounds} rounds` : ""} />
        <Tile label="Active days" value={t ? `${t.activeDays}` : "–"} unit="" hint="Days with at least one round" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <ActivityChart days={data?.days ?? null} />
        {data ? <WeightCard initial={data.weightKg} onSaved={(w) => setData((d) => d && { ...d, weightKg: w })} /> : <div className="card animate-pulse" />}
      </div>

      {/* Personal bests */}
      <section className="mt-5 card">
        <h2 className="font-display text-xl font-bold">Personal bests</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {GAMES.map((g) => {
            const b = data?.bests[g.id];
            return (
              <Link key={g.id} href={`/play/${g.id}`} className="group flex items-center gap-3 rounded-2xl border border-line p-3 transition hover:border-white/20">
                <GameArt g={g} className="h-14 w-24 shrink-0 rounded-xl" />
                <div className="min-w-0">
                  <p className="truncate font-semibold">{g.name}</p>
                  {b ? <p className="text-sm"><span className="font-display text-lg font-bold">{b.score}</span> <span className="text-mute">{g.unit} · {b.diff}</span></p>
                    : <p className="text-sm text-mute group-hover:text-lime">Not played yet →</p>}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {/* AI coach */}
        <section className="card">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold">AI coach</h2>
              <p className="text-sm text-mute">A two-week review and a plan for next week.</p>
            </div>
            <button className="btn-primary !py-2" onClick={coach} disabled={busy}>{busy ? "Analysing…" : "Get review"}</button>
          </div>
          <p className="mt-2 text-xs text-mute">Only aggregate game stats are sent to the model. No names, no video.</p>
          {msg && <p className="mt-3 rounded-xl border border-red/30 bg-red/5 p-3 text-sm text-red">{msg}</p>}
          {data?.reports.map((r) => (
            <article key={r.id} className="mt-4 whitespace-pre-wrap rounded-2xl border border-line bg-panel-2 p-4 text-sm leading-relaxed">
              <p className="mb-2 text-xs text-mute">{new Date(r.createdAt).toLocaleString()}</p>{r.body}
            </article>
          ))}
        </section>

        {/* Recent */}
        <section className="card">
          <h2 className="font-display text-xl font-bold">Recent rounds</h2>
          {data && !data.rounds.length && <p className="mt-3 text-mute">No rounds yet. <Link href="/games" className="text-lime underline">Pick a game</Link></p>}
          <ul className="mt-3 divide-y divide-line">
            {data?.rounds.map((r) => {
              const g = getGame(r.gameId);
              return (
                <li key={r.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: g?.accent[0] }} />
                  <span className="flex-1 truncate font-medium">{g?.name ?? r.gameId} <span className="text-mute">· {r.diff}</span></span>
                  <span className="text-lime">{"★".repeat(r.stars)}<span className="text-white/15">{"★".repeat(3 - r.stars)}</span></span>
                  <span className="w-20 text-right font-display font-bold tabular-nums">{r.score}</span>
                  <span className="w-16 text-right text-mute tabular-nums">{r.kcal} kcal</span>
                  <span className="hidden w-20 text-right text-mute sm:block">{new Date(r.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}

function Tile({ label, value, unit, hint, accent }: { label: string; value: string; unit: string; hint: string; accent?: boolean }) {
  return (
    <div className={`card !p-5 ${accent ? "!border-lime/30" : ""}`}>
      <p className="text-xs uppercase tracking-wider text-mute">{label}</p>
      <p className="mt-2 font-display text-4xl font-bold tabular-nums">{value}<span className="ml-1.5 text-base font-medium text-mute">{unit}</span></p>
      <p className="mt-1 text-xs text-mute">{hint}</p>
    </div>
  );
}

/** 14-day column chart. One series, one axis; metric switch swaps the series rather than adding a second axis. */
const BAR = "#72a00c"; // lime step validated for the dark surface (L 0.48–0.67, ≥3:1)
function ActivityChart({ days }: { days: Day[] | null }) {
  const [metric, setMetric] = useState<"kcal" | "minutes">("kcal");
  const [hover, setHover] = useState<number | null>(null);
  const vals = (days ?? []).map((d) => d[metric]);
  const max = Math.max(1, ...vals);
  const step = niceStep(max), top = Math.ceil(max / step) * step;
  const peak = vals.indexOf(Math.max(...vals));
  const unit = metric === "kcal" ? "kcal" : "min";
  const H = 180;
  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">{metric === "kcal" ? "Active calories" : "Active minutes"}, last 14 days</h2>
          <p className="text-sm text-mute">Per day, all games</p>
        </div>
        <div className="seg">
          {(["kcal", "minutes"] as const).map((m) => <button key={m} aria-pressed={metric === m} onClick={() => setMetric(m)} className={`seg-item ${metric === m ? "!bg-white !text-black" : ""}`}>{m === "kcal" ? "Calories" : "Minutes"}</button>)}
        </div>
      </div>
      {!days ? <div className="mt-6 h-[220px] animate-pulse rounded-xl bg-white/5" /> : (
        <div className="relative mt-6 pl-10">
          {/* Recessive grid + y ticks */}
          {[0, 0.5, 1].map((k) => (
            <div key={k} className="absolute left-10 right-0 border-t border-white/[.06]" style={{ top: H - H * k }}>
              <span className="absolute -left-10 -top-2 w-8 text-right text-[11px] tabular-nums text-mute">{Math.round(top * k)}</span>
            </div>
          ))}
          <div className="relative flex items-end gap-[2px]" style={{ height: H }} onMouseLeave={() => setHover(null)}>
            {days.map((d, i) => {
              const v = d[metric], h = (v / top) * H;
              return (
                <button key={d.date} className="group relative flex h-full flex-1 items-end justify-center outline-none"
                  onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                  aria-label={`${fmtDay(d.date)}: ${v} ${unit}, ${d.rounds} rounds`}>
                  <span className="w-full max-w-6 rounded-t-[4px] transition-[filter]"
                    style={{ height: v > 0 ? Math.max(2, h) : 0, background: BAR, filter: hover === i ? "brightness(1.35)" : undefined }} />
                  {i === peak && v > 0 && hover === null && (
                    <span className="absolute text-[11px] font-semibold tabular-nums text-fg" style={{ bottom: h + 4 }}>{v}</span>
                  )}
                </button>
              );
            })}
            {hover !== null && (
              <div className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-xs shadow-xl"
                style={{ left: `${((hover + 0.5) / days.length) * 100}%`, bottom: (days[hover][metric] / top) * H + 10 }}>
                <p className="font-semibold">{fmtDay(days[hover].date)}</p>
                <p className="tabular-nums text-fg">{days[hover][metric]} {unit}</p>
                <p className="text-mute">{days[hover].rounds} rounds</p>
              </div>
            )}
          </div>
          <div className="mt-2 flex border-t border-white/20 pt-2 text-[11px] text-mute">
            {days.map((d, i) => <span key={d.date} className="flex-1 text-center">{i % 2 === 1 || i === days.length - 1 ? (i === days.length - 1 ? "Today" : fmtDay(d.date, true)) : ""}</span>)}
          </div>
          <table className="sr-only">
            <caption>{metric} per day</caption>
            <thead><tr><th>Date</th><th>{unit}</th><th>Rounds</th></tr></thead>
            <tbody>{days.map((d) => <tr key={d.date}><td>{d.date}</td><td>{d[metric]}</td><td>{d.rounds}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function WeightCard({ initial, onSaved }: { initial: number; onSaved: (w: number) => void }) {
  const [w, setW] = useState(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  async function save() {
    setState("saving");
    const kg = Math.round(w);
    const res = await authClient.updateUser({ weightKg: kg });
    setState(res.error ? "error" : "saved");
    if (!res.error) { setW(kg); onSaved(kg); }
  }
  return (
    <section className="card flex flex-col">
      <h2 className="font-display text-xl font-bold">Calorie settings</h2>
      <p className="mt-1 text-sm text-mute">Calories are estimated as MET × body weight × time. Each game has its own MET value, from 2.8 for Zen Flow to 8.0 for HIIT Blitz.</p>
      <label className="mt-5 text-xs uppercase tracking-wider text-mute" htmlFor="kg">Body weight</label>
      <div className="mt-2 flex gap-2">
        <div className="relative flex-1">
          <input id="kg" type="number" min={30} max={250} value={w} onChange={(e) => { setW(Number(e.target.value)); setState("idle"); }} className="input pr-12" />
          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-mute">kg</span>
        </div>
        <button className="btn-ghost" onClick={save} disabled={state === "saving" || w < 30 || w > 250 || w === initial}>{state === "saving" ? "Saving…" : "Save"}</button>
      </div>
      <p className="mt-2 h-4 text-xs">{state === "saved" && <span className="text-lime">✓ Applies to new rounds</span>}{state === "error" && <span className="text-red">Couldn&apos;t save</span>}</p>
      <p className="mt-auto pt-4 text-xs text-mute">These are estimates for motivation, not medical measurements.</p>
    </section>
  );
}

function niceStep(max: number) {
  const raw = max / 2, p = 10 ** Math.floor(Math.log10(raw)), n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
function fmtDay(iso: string, short = false) {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString(undefined, short ? { day: "numeric", month: "numeric", timeZone: "UTC" } : { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
