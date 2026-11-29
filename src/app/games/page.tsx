import type { Metadata } from "next";
import { GAMES } from "@/games/catalog";
import { GameGrid } from "@/components/GameGrid";

export const metadata: Metadata = { title: "All games" };

export default function GamesPage() {
  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="text-4xl font-black">All games</h1>
      <GameGrid games={GAMES} />
    </main>
  );
}
