"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { BoardTable, useBoard } from "@/components/Leaderboard";

export function FullBoard() {
  const q = useSearchParams(), router = useRouter();
  const kind = q.get("kind") === "class" ? "class" : "family";
  const period = q.get("period") === "all" ? "all" : "week";
  const metric = q.get("metric") ?? "stars";
  const { rows, status } = useBoard(kind, period, metric, 50);
  const set = (k: string, v: string) => { const n = new URLSearchParams(q); n.set(k, v); router.replace(`?${n}`, { scroll: false }); };
  const seg = (k: string, cur: string, opts: [string, string][]) => (
    <div className="inline-flex rounded-full bg-white p-1 ring-1 ring-ink/10">
      {opts.map(([v, l]) => (
        <button key={v} onClick={() => set(k, v)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${cur === v ? "bg-ink text-white" : ""}`}>{l}</button>
      ))}
    </div>
  );
  return (
    <div className="card mt-6">
      <div className="flex flex-wrap items-center gap-3">
        {seg("kind", kind, [["family", "🏠 Families"], ["class", "🏫 Classes"]])}
        {seg("period", period, [["week", "This week"], ["all", "All time"]])}
        {seg("metric", metric, [["stars", "Stars"], ["rounds", "Rounds"], ["minutes", "Minutes"]])}
        <span className={`ml-auto text-xs font-bold ${status === "live" ? "text-green-600" : "text-ink/40"}`}>● {status}</span>
      </div>
      <div className="mt-4"><BoardTable rows={rows} metric={metric} /></div>
    </div>
  );
}
