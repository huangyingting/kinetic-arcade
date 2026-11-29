import type { Metadata } from "next";
import { Suspense } from "react";
import { FullBoard } from "./FullBoard";

export const metadata: Metadata = { title: "Leaderboard" };

export default function LeaderboardPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="text-4xl font-black">Global leaderboard</h1>
      <p className="mt-2 text-ink/60">Ranked by account: only nicknames are shown, never children&apos;s names. Updates live as rounds finish.</p>
      <Suspense fallback={<div className="card mt-6 h-96" />}>
        <FullBoard />
      </Suspense>
    </main>
  );
}
