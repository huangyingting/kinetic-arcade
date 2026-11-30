"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export interface Row { userId: string; name: string; image: string | null; value: number; rounds: number }
type Status = "connecting" | "live" | "offline";
export interface BoardQuery { period: string; metric?: string; game?: string | null; limit?: number }

/** Subscribes to the SSE board stream, reconnecting with backoff. */
export function useBoard({ period, metric = "kcal", game = null, limit = 10 }: BoardQuery) {
  const qs = new URLSearchParams({ period, metric, limit: String(limit), ...(game ? { game } : {}) }).toString();
  // Rows are tagged with the query they belong to, so switching boards shows a skeleton instead of stale rows.
  const [data, setData] = useState<{ qs: string; rows: Row[] } | null>(null);
  const [status, setStatus] = useState<Status>("connecting");
  useEffect(() => {
    let es: EventSource | null = null, retry = 2000, timer: ReturnType<typeof setTimeout>;
    const connect = () => {
      es = new EventSource(`/api/v1/leaderboard/stream?${qs}`);
      es.addEventListener("board", (e) => { retry = 2000; setStatus("live"); setData({ qs, rows: JSON.parse((e as MessageEvent).data).rows }); });
      es.onerror = () => {
        es?.close(); setStatus("offline");
        timer = setTimeout(connect, retry); retry = Math.min(60_000, retry * 2);
      };
    };
    connect();
    return () => { es?.close(); clearTimeout(timer); };
  }, [qs]);
  return { rows: data?.qs === qs ? data.rows : null, status };
}

export const METRIC_UNIT: Record<string, string> = { kcal: "kcal", minutes: "min", stars: "★", rounds: "rounds" };

export function LiveDot({ status }: { status: Status }) {
  return (
    <span className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${status === "live" ? "text-lime" : "text-mute"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${status === "live" ? "animate-pulse-dot bg-lime" : "bg-mute"}`} />{status}
    </span>
  );
}

export function BoardTable({ rows, unit, me }: { rows: Row[] | null; unit: string; me?: string }) {
  if (!rows) return <div className="space-y-2 py-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-11 animate-pulse rounded-xl bg-white/5" />)}</div>;
  if (!rows.length) return <p className="py-8 text-center text-sm text-mute">No rounds yet this period. Claim the top spot.</p>;
  const top = Math.max(1, rows[0].value);
  return (
    <ol className="space-y-1.5">
      {rows.map((r, i) => (
        <li key={r.userId} className={`relative isolate flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 ${r.userId === me ? "ring-1 ring-lime/60" : ""}`}>
          <span className="absolute inset-y-0 left-0 -z-10 bg-white/[.04]" style={{ width: `${(r.value / top) * 100}%` }} />
          <span className={`w-6 text-center font-display font-bold ${i === 0 ? "text-lime" : i < 3 ? "text-fg" : "text-mute"}`}>{i + 1}</span>
          <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-violet/60 to-cyan/40 text-xs font-bold">{r.name.slice(0, 1).toUpperCase()}</span>
          <span className="flex-1 truncate font-medium">{r.name}</span>
          <span className="text-xs text-mute">{r.rounds} rds</span>
          <span className="w-24 text-right font-display font-bold tabular-nums">{r.value.toLocaleString()} <span className="text-xs font-normal text-mute">{unit}</span></span>
        </li>
      ))}
    </ol>
  );
}

export function BoardPreview({ title, sub, q, href }: { title: string; sub: string; q: BoardQuery; href: string }) {
  const { rows, status } = useBoard({ limit: 5, ...q });
  return (
    <div className="card">
      <div className="flex items-start justify-between">
        <div><h3 className="font-display text-xl font-bold">{title}</h3><p className="text-sm text-mute">{sub}</p></div>
        <LiveDot status={status} />
      </div>
      <div className="mt-4"><BoardTable rows={rows} unit={q.game ? "pts" : METRIC_UNIT[q.metric ?? "kcal"]} /></div>
      <Link href={href} className="mt-4 inline-block text-sm font-semibold text-lime hover:underline">Full leaderboard →</Link>
    </div>
  );
}
