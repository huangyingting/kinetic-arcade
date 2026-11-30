"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { GAMES, getGame } from "@/games/catalog";
import { useSession } from "@/lib/auth-client";
import { BoardTable, LiveDot, METRIC_UNIT, useBoard } from "@/components/Leaderboard";

export function FullBoard() {
  const q = useSearchParams(), router = useRouter();
  const me = useSession().data?.user.id;
  const game = getGame(q.get("game") ?? "")?.id ?? null;
  const period = q.get("period") === "all" ? "all" : "week";
  const metric = ["minutes", "stars", "rounds"].includes(q.get("metric") ?? "") ? q.get("metric")! : "kcal";
  const { rows, status } = useBoard({ period, metric, game, limit: 50 });
  const set = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(q);
    for (const [k, v] of Object.entries(patch)) if (v) n.set(k, v); else n.delete(k);
    router.replace(`?${n}`, { scroll: false });
  };
  const seg = (cur: string, opts: [string, string][], on: (v: string) => void) => (
    <div className="seg">
      {opts.map(([v, l]) => <button key={v} aria-pressed={cur === v} onClick={() => on(v)} className={`seg-item ${cur === v ? "!bg-white !text-black" : ""}`}>{l}</button>)}
    </div>
  );
  return (
    <div className="mt-8">
      <div className="flex gap-2 overflow-x-auto pb-2">
        <button aria-pressed={!game} onClick={() => set({ game: null })} className={`chip shrink-0 !px-4 !py-2 !text-sm ${!game ? "!border-lime !bg-lime !text-black" : "hover:!text-fg"}`}>All games</button>
        {GAMES.map((g) => (
          <button key={g.id} aria-pressed={game === g.id} onClick={() => set({ game: g.id, metric: null })} className={`chip shrink-0 !px-4 !py-2 !text-sm ${game === g.id ? "!text-black" : "hover:!text-fg"}`}
            style={game === g.id ? { background: g.accent[0], borderColor: g.accent[0] } : undefined}>{g.name}</button>
        ))}
      </div>
      <div className="card mt-4">
        <div className="flex flex-wrap items-center gap-3">
          {seg(period, [["week", "This week"], ["all", "All time"]], (v) => set({ period: v }))}
          {!game && seg(metric, [["kcal", "Calories"], ["minutes", "Minutes"], ["stars", "Stars"], ["rounds", "Rounds"]], (v) => set({ metric: v }))}
          {game && <span className="text-sm text-mute">Best single round</span>}
          <span className="ml-auto"><LiveDot status={status} /></span>
        </div>
        <div className="mt-5"><BoardTable rows={rows} unit={game ? getGame(game)!.unit : METRIC_UNIT[metric]} me={me} /></div>
      </div>
    </div>
  );
}
