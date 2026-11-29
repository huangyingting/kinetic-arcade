import type { Metadata } from "next";
import { Suspense } from "react";
import { GAMES } from "@/games/catalog";
import { GameGrid } from "@/components/GameGrid";

export const metadata: Metadata = { title: "Games" };

export default function GamesPage() {
  return (
    <main className="mx-auto max-w-7xl px-5 py-14">
      <p className="eyebrow">Library</p>
      <h1 className="mt-3 font-display text-5xl font-bold">Choose your workout</h1>
      <p className="mt-3 max-w-2xl text-mute">Every game runs 45–90 seconds, scales across three difficulties, and tracks the stats that matter for its goal.</p>
      <Suspense fallback={<div className="mt-8 h-96" />}>
        <GameGrid games={GAMES} />
      </Suspense>
    </main>
  );
}
