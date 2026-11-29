import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GAMES, TAG_LABEL, getGame } from "@/games/catalog";
import { PreloadModel } from "@/components/PreloadModel";

export function generateStaticParams() {
  return GAMES.map((g) => ({ id: g.id }));
}

export async function generateMetadata({ params }: PageProps<"/game/[id]">): Promise<Metadata> {
  const g = getGame((await params).id);
  return g ? { title: `${g.name}: webcam motion game`, description: g.short } : {};
}

export default async function GamePage({ params }: PageProps<"/game/[id]">) {
  const g = getGame((await params).id);
  if (!g) notFound();
  const jsonLd = {
    "@context": "https://schema.org", "@type": "VideoGame", name: g.name, description: g.short,
    gamePlatform: "Web browser", typicalAgeRange: `${g.age}-${g.ageMax}`, offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
  };
  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PreloadModel />
      <div className="grid aspect-[21/9] place-items-center rounded-3xl text-8xl" style={{ background: `${g.color}22` }}>{g.emoji}</div>
      <h1 className="mt-6 text-4xl font-black">{g.name}</h1>
      <p className="mt-2 text-lg text-ink/70">{g.short}</p>
      <p className="mt-2 text-sm font-bold text-ink/50">
        Ages {g.age}–{g.ageMax} · {g.intensity} activity · {g.tags.map((t) => TAG_LABEL[t]).join(" / ")} · {g.duration}s rounds
        {g.duo && ` · 2 players (${g.duo})`}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href={`/play/${g.id}`} className="btn-primary text-lg">Play now →</Link>
        <Link href={`/play/${g.id}?demo=1`} className="btn-ghost text-lg">Watch the demo</Link>
      </div>
      <div className="mt-10 grid gap-5 md:grid-cols-2">
        <div className="card">
          <h2 className="text-xl font-black">How to play</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          <p className="mt-4 text-sm text-ink/60">{g.framing === "full" ? "Stand 2–3 m back so your whole body is in view." : "Stand about 1.5 m back; waist-up is enough."}</p>
        </div>
        <div className="card">
          <h2 className="text-xl font-black">What it practises</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5">{g.practice.map((s) => <li key={s}>{s}</li>)}</ul>
          <h3 className="mt-4 font-black">Stars (medium)</h3>
          <p className="text-ink/70">{g.stars.medium.map((n, i) => `${"⭐".repeat(i + 1)} ${n} ${g.unit}`).join(" · ")}</p>
        </div>
      </div>
    </main>
  );
}
