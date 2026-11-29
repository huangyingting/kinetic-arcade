"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getGame } from "@/games/catalog";
import { authClient } from "@/lib/auth-client";

interface Round { id: string; gameId: string; diff: string; score: number; stars: number; secs: number; createdAt: string }
interface Report { id: string; body: string; createdAt: string }

const REPORT_ERRORS: Record<string, string> = {
  AI_OFF: "The AI report isn't configured on this server (set DEEPSEEK_API_KEY).",
  REPORT_TOO_FEW: "Play at least 3 rounds in the last two weeks first.",
  REPORT_FAILED: "The report couldn't be written. Try again in a moment.",
};

export function AccountView() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [data, setData] = useState<{ rounds: Round[]; reports: Report[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (session) fetch("/api/v1/me/summary").then((r) => r.json()).then(setData);
  }, [session]);

  if (isPending) return <div className="card h-64" />;
  if (!session) return <div className="card text-center"><p className="font-bold">You&apos;re not signed in.</p><Link className="btn-primary mt-4" href="/login">Sign in</Link></div>;

  const rounds = data?.rounds ?? [];
  const stars = rounds.reduce((a, r) => a + r.stars, 0);
  const mins = Math.round(rounds.reduce((a, r) => a + r.secs, 0) / 60);

  async function report() {
    setBusy(true); setMsg(null);
    const res = await fetch("/api/v1/me/reports", { method: "POST" });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setMsg(REPORT_ERRORS[j.code] ?? j.code);
    setData((d) => d && { ...d, reports: [j, ...d.reports] });
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-4xl font-black">Hi, {session.user.name}</h1>
        <button className="btn-ghost !py-2" onClick={async () => { await authClient.signOut(); router.push("/"); router.refresh(); }}>Sign out</button>
      </div>
      <p className="text-ink/60">{session.user.accountKind === "class" ? "🏫 Class account" : "🏠 Family account"} · {session.user.email}</p>
      <div className="mt-6 grid grid-cols-3 gap-4">
        {[["Rounds", rounds.length], ["Stars", stars], ["Active minutes", mins]].map(([l, v]) => (
          <div key={l} className="card text-center"><p className="text-3xl font-black">{v}</p><p className="text-sm text-ink/60">{l}</p></div>
        ))}
      </div>
      <div className="card mt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black">✨ AI growth report</h2>
          <button className="btn-primary !py-2" onClick={report} disabled={busy}>{busy ? "Writing…" : "Generate"}</button>
        </div>
        <p className="text-sm text-ink/50">Only aggregate game statistics are sent to the AI model, never names or images.</p>
        {msg && <p className="mt-3 text-sm font-bold text-red-600">{msg}</p>}
        {data?.reports.map((r) => (
          <article key={r.id} className="mt-4 whitespace-pre-wrap rounded-2xl bg-paper p-4 text-sm">
            <p className="mb-2 text-xs text-ink/40">{new Date(r.createdAt).toLocaleString()}</p>{r.body}
          </article>
        ))}
      </div>
      <div className="card mt-6">
        <h2 className="text-xl font-black">Recent rounds</h2>
        {!rounds.length && <p className="mt-2 text-ink/50">No rounds yet. <Link href="/games" className="text-brand underline">Pick a game</Link></p>}
        <ul className="mt-2 divide-y divide-ink/5">
          {rounds.map((r) => { const g = getGame(r.gameId); return (
            <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="text-xl">{g?.emoji}</span><span className="flex-1 font-bold">{g?.name ?? r.gameId} <span className="font-normal text-ink/50">({r.diff})</span></span>
              <span>{"⭐".repeat(r.stars) || "–"}</span><span className="w-20 text-right font-black">{r.score} {g?.unit}</span>
              <span className="w-28 text-right text-ink/40">{new Date(r.createdAt).toLocaleDateString()}</span>
            </li>); })}
        </ul>
      </div>
    </>
  );
}
