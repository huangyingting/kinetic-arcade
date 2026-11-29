"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

interface Row { userId: string; name: string; image: string | null; stars: number; rounds: number; minutes: number }
type Status = "connecting" | "live" | "offline";

/** Subscribes to the SSE board stream, reconnecting with backoff. */
export function useBoard(kind: string, period: string, metric = "stars", limit = 10) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [status, setStatus] = useState<Status>("connecting");
  useEffect(() => {
    let es: EventSource | null = null, retry = 2000, timer: ReturnType<typeof setTimeout>;
    const qs = new URLSearchParams({ kind, period, metric, limit: String(limit) });
    const connect = () => {
      es = new EventSource(`/api/v1/leaderboard/stream?${qs}`);
      es.addEventListener("board", (e) => { retry = 2000; setStatus("live"); setRows(JSON.parse((e as MessageEvent).data).rows); });
      es.onerror = () => {
        es?.close(); setStatus("offline");
        timer = setTimeout(connect, retry); retry = Math.min(60_000, retry * 2);
      };
    };
    connect();
    return () => { es?.close(); clearTimeout(timer); };
  }, [kind, period, metric, limit]);
  return { rows, status };
}

export function BoardTable({ rows, metric = "stars" }: { rows: Row[] | null; metric?: string }) {
  if (!rows) return <p className="py-6 text-ink/50">Finding out who has the most stars…</p>;
  if (!rows.length) return <p className="py-6 text-ink/50">No rounds yet this period. Be the first!</p>;
  const val = (r: Row) => (metric === "rounds" ? `${r.rounds} rounds` : metric === "minutes" ? `${r.minutes} min` : `⭐ ${r.stars}`);
  return (
    <ol className="divide-y divide-ink/5">
      {rows.map((r, i) => (
        <li key={r.userId} className="flex items-center gap-3 py-2.5">
          <span className="w-7 text-center font-black text-ink/40">{i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span>
          <span className="grid h-8 w-8 place-items-center rounded-full bg-brand/15 font-black text-brand">{r.name.slice(0, 1).toUpperCase()}</span>
          <span className="flex-1 truncate font-bold">{r.name}</span>
          <span className="font-black">{val(r)}</span>
        </li>
      ))}
    </ol>
  );
}

export function BoardPreview({ kind, title }: { kind: "family" | "class"; title: string }) {
  const { rows, status } = useBoard(kind, "week", "stars", 5);
  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-black">{title}</h3>
        <span className={`text-xs font-bold ${status === "live" ? "text-green-600" : "text-ink/40"}`}>● {status}</span>
      </div>
      <p className="text-sm text-ink/50">Stars this week</p>
      <BoardTable rows={rows} />
      <Link href={`/leaderboard?kind=${kind}`} className="text-sm font-bold text-brand">Full leaderboard →</Link>
    </div>
  );
}
