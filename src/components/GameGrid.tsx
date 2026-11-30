"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { TAG_LABEL, type GameMeta, type Tag } from "@/games/catalog";
import { GameCard } from "./GameCard";

const GOALS: { tag: Tag | null; label: string }[] = [
  { tag: null, label: "All" }, { tag: "cardio", label: "Cardio" }, { tag: "strength", label: "Strength" },
  { tag: "reflex", label: "Reflex" }, { tag: "agility", label: "Agility" }, { tag: "mobility", label: "Mobility" }, { tag: "versus", label: TAG_LABEL.versus },
];

export function GameGrid({ games }: { games: GameMeta[] }) {
  const q = useSearchParams(), router = useRouter();
  const tag = (q.get("focus") as Tag | null) ?? null;
  const intensity = Number(q.get("intensity")) || 0;
  const set = (k: string, v: string | null) => {
    const n = new URLSearchParams(q);
    if (v) n.set(k, v); else n.delete(k);
    router.replace(`?${n}`, { scroll: false });
  };
  const shown = games.filter((g) => (!tag || g.tags.includes(tag)) && (!intensity || g.intensity === intensity));
  return (
    <>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <div className="seg flex-wrap">
          {GOALS.map((x) => (
            <button key={x.label} aria-pressed={tag === x.tag} onClick={() => set("focus", x.tag)} className={`seg-item ${tag === x.tag ? "!bg-lime !text-black" : ""}`}>{x.label}</button>
          ))}
        </div>
        <div className="seg">
          {[[0, "Any intensity"], [1, "Low"], [2, "Medium"], [3, "High"]].map(([v, l]) => (
            <button key={v} aria-pressed={intensity === v} onClick={() => set("intensity", v ? String(v) : null)} className={`seg-item ${intensity === v ? "!bg-white !text-black" : ""}`}>{l}</button>
          ))}
        </div>
      </div>
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((g, i) => <GameCard key={g.id} g={g} index={i} />)}
      </div>
      {!shown.length && <p className="mt-16 text-center text-mute">No games match those filters.</p>}
    </>
  );
}
