import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GAMES, getGame } from "@/games/catalog";
import { PlayClient } from "./PlayClient";

export function generateStaticParams() {
  return GAMES.map((g) => ({ id: g.id }));
}

export async function generateMetadata({ params }: PageProps<"/play/[id]">): Promise<Metadata> {
  const g = getGame((await params).id);
  return { title: g ? `Play ${g.name}` : "Play", robots: { index: false } };
}

export default async function PlayPage({ params }: PageProps<"/play/[id]">) {
  const meta = getGame((await params).id);
  if (!meta) notFound();
  return (
    <main className="mx-auto max-w-7xl px-3 py-4">
      <Suspense fallback={<div className="card mx-auto h-96 max-w-xl" />}>
        <PlayClient meta={meta} />
      </Suspense>
    </main>
  );
}
