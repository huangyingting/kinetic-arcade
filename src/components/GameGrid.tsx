"use client";
import { useState } from "react";
import { TAG_LABEL, type GameMeta, type Tag } from "@/games/catalog";
import { GameCard } from "./GameCard";

const AGES = [
  { id: "all", label: "All ages", ok: () => true },
  { id: "k", label: "Ages 3–6", ok: (g: GameMeta) => g.age <= 6 },
  { id: "p", label: "Ages 6–12", ok: (g: GameMeta) => g.age <= 12 && g.ageMax >= 6 },
  { id: "t", label: "Ages 12–18", ok: (g: GameMeta) => g.ageMax >= 12 },
];

export function GameGrid({ games }: { games: GameMeta[] }) {
  const [age, setAge] = useState("all");
  const [tag, setTag] = useState<Tag | null>(null);
  const tags = [...new Set(games.flatMap((g) => g.tags))];
  const ageOk = AGES.find((a) => a.id === age)!.ok;
  const shown = games.filter((g) => ageOk(g) && (!tag || g.tags.includes(tag)));
  const chip = (on: boolean) => `rounded-full px-4 py-1.5 text-sm font-bold ring-1 ${on ? "bg-ink text-white ring-ink" : "bg-white ring-ink/10"}`;
  return (
    <>
      <div className="mt-6 flex flex-wrap gap-2">
        {AGES.map((a) => <button key={a.id} className={chip(age === a.id)} onClick={() => setAge(a.id)}>{a.label}</button>)}
        <span className="mx-2 w-px bg-ink/10" />
        {tags.map((t) => <button key={t} className={chip(tag === t)} onClick={() => setTag(tag === t ? null : t)}>{TAG_LABEL[t]}</button>)}
      </div>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((g) => <GameCard key={g.id} g={g} />)}
      </div>
      {!shown.length && <p className="mt-10 text-center text-ink/50">No games match those filters.</p>}
    </>
  );
}
