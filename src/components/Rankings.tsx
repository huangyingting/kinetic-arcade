"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getGame } from "@/games/catalog";

const CATS = [
  { k: "popular", t: "🔥 Most popular", d: "Played by the most kids" },
  { k: "easiest", t: "⭐ Easiest stars", d: "Most 3-star first tries" },
  { k: "hardest", t: "💪 Most challenging", d: "Fewest players reach 3 stars" },
  { k: "replay", t: "🔁 Play it again", d: "Most rounds per player" },
  { k: "duo", t: "🤝 Best for two", d: "Most two-player rounds" },
] as const;

export function Rankings() {
  const [data, setData] = useState<Record<string, string[]> | null>(null);
  useEffect(() => { fetch("/api/v1/rankings").then((r) => r.json()).then(setData).catch(() => setData({})); }, []);
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {CATS.map((c) => (
        <div key={c.k} className="card !p-4">
          <h3 className="font-black">{c.t}</h3>
          <p className="text-xs text-ink/50">{c.d}</p>
          <ol className="mt-2 space-y-1 text-sm">
            {!data && <li className="text-ink/40">Counting…</li>}
            {data && !data[c.k]?.length && <li className="text-ink/40">Not enough plays yet</li>}
            {data?.[c.k]?.map((id) => {
              const g = getGame(id);
              return g && <li key={id}><Link className="font-bold hover:text-brand" href={`/game/${id}`}>{g.emoji} {g.name}</Link></li>;
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}
