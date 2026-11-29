"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getGame } from "@/games/catalog";

const CATS = [
  { k: "popular", t: "Most played", d: "Most distinct players" },
  { k: "burn", t: "Biggest burn", d: "Highest kcal per round" },
  { k: "hardest", t: "Toughest 3★", d: "Fewest players reach 3 stars" },
  { k: "replay", t: "Most addictive", d: "Rounds per player" },
  { k: "duo", t: "Best head-to-head", d: "Most 2-player rounds" },
] as const;

export function Rankings() {
  const [data, setData] = useState<Record<string, string[]> | null>(null);
  useEffect(() => { fetch("/api/v1/rankings").then((r) => r.json()).then(setData).catch(() => setData({})); }, []);
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {CATS.map((c) => (
        <div key={c.k} className="card !p-5">
          <h3 className="font-display font-bold">{c.t}</h3>
          <p className="text-xs text-mute">{c.d}</p>
          <ol className="mt-3 space-y-1.5 text-sm">
            {!data && <li className="h-4 w-24 animate-pulse rounded bg-white/5" />}
            {data && !data[c.k]?.length && <li className="text-mute">Not enough plays yet</li>}
            {data?.[c.k]?.map((id, i) => {
              const g = getGame(id);
              return g && (
                <li key={id} className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: g.accent[0] }} />
                  <Link className="hover:text-lime" href={`/game/${id}`}>{i + 1}. {g.name}</Link>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}
