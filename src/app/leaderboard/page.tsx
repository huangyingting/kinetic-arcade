import type { Metadata } from "next";
import { Suspense } from "react";
import { FullBoard } from "./FullBoard";
import { ServerOnly } from "@/components/ServerOnly";

export const metadata: Metadata = { title: "Leaderboard" };

export default function LeaderboardPage() {
  return (
    <main className="mx-auto max-w-4xl px-5 py-14">
      <p className="eyebrow">Compete</p>
      <h1 className="mt-3 font-display text-5xl font-bold">Leaderboard</h1>
      <p className="mt-3 text-mute">Activity totals across every game, or best single-round scores per game. Updates live as rounds finish.</p>
      <Suspense fallback={<div className="card mt-8 h-96" />}>
        <ServerOnly feature="Leaderboards"><FullBoard /></ServerOnly>
      </Suspense>
    </main>
  );
}
