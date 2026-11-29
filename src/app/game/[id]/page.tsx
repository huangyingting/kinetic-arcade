import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GAMES, INTENSITY, TAG_LABEL, getGame, kcalFor } from "@/games/catalog";
import { GameArt, IntensityBars } from "@/components/GameArt";
import { GameCard } from "@/components/GameCard";
import { BoardPreview } from "@/components/Leaderboard";
import { STATIC } from "@/lib/site";
import { PreloadModel } from "@/components/PreloadModel";

export function generateStaticParams() {
  return GAMES.map((g) => ({ id: g.id }));
}

export async function generateMetadata({ params }: PageProps<"/game/[id]">): Promise<Metadata> {
  const g = getGame((await params).id);
  return g ? { title: `${g.name}: webcam ${g.tags[0]} game`, description: g.short } : {};
}

export default async function GamePage({ params }: PageProps<"/game/[id]">) {
  const g = getGame((await params).id);
  if (!g) notFound();
  const jsonLd = {
    "@context": "https://schema.org", "@type": "VideoGame", name: g.name, description: g.blurb,
    gamePlatform: "Web browser", genre: g.tags.map((t) => TAG_LABEL[t]), offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
  };
  const specs: [string, React.ReactNode][] = [
    ["Round", `${g.duration}s`],
    ["Est. burn", `~${kcalFor(g, g.duration)} kcal`],
    ["Intensity", <span key="i" className="flex items-center gap-2"><IntensityBars level={g.intensity} color={g.accent[0]} />{INTENSITY[g.intensity]}</span>],
    ["Framing", g.framing === "full" ? "Head to toe" : "Waist up"],
    ["Players", g.duo ? "1 or 2 (versus)" : "Solo"],
  ];
  const more = GAMES.filter((x) => x.id !== g.id && x.tags.some((t) => g.tags.includes(t) && t !== "versus")).slice(0, 3);
  return (
    <main className="mx-auto max-w-7xl px-5 py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PreloadModel />
      <Link href="/games" className="text-sm text-mute hover:text-fg">← All games</Link>
      <section className="relative mt-4 overflow-hidden rounded-[2rem] border border-line">
        <GameArt g={g} className="aspect-[21/9] w-full min-h-72" />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-6 md:p-10">
          <div className="flex flex-wrap gap-2">{g.tags.map((t) => <span key={t} className="chip !bg-black/50 !text-fg">{TAG_LABEL[t]}</span>)}</div>
          <h1 className="mt-3 font-display text-5xl font-bold md:text-6xl">{g.name}</h1>
          <p className="mt-2 max-w-2xl text-lg text-fg/80">{g.short}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/play/${g.id}`} className="btn-primary !px-7 !py-3.5 text-base">Play now</Link>
            <Link href={`/play/${g.id}?demo=1`} className="btn-ghost !px-7 !py-3.5 text-base">Watch demo</Link>
          </div>
        </div>
      </section>

      <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {specs.map(([k, v]) => (
          <div key={k} className="card !p-4"><p className="text-xs uppercase tracking-wider text-mute">{k}</p><p className="mt-1 font-display text-lg font-bold">{v}</p></div>
        ))}
      </section>

      <section className="mt-6 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-5">
          <div className="card">
            <h2 className="font-display text-2xl font-bold">About</h2>
            <p className="mt-3 leading-relaxed text-mute">{g.blurb}</p>
            <h3 className="mt-6 font-display text-lg font-bold">How to play</h3>
            <ol className="mt-3 space-y-3">
              {g.steps.map((s, i) => (
                <li key={s} className="flex gap-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-black" style={{ background: g.accent[0] }}>{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="card">
              <h3 className="font-display text-lg font-bold">Trains</h3>
              <ul className="mt-3 space-y-2 text-mute">{g.trains.map((s) => <li key={s} className="flex items-center gap-2"><span style={{ color: g.accent[0] }}>●</span>{s}</li>)}</ul>
            </div>
            <div className="card">
              <h3 className="font-display text-lg font-bold">Star targets</h3>
              <table className="mt-3 w-full text-sm">
                <tbody>
                  {(["easy", "medium", "hard"] as const).map((d) => (
                    <tr key={d} className="border-b border-line last:border-0">
                      <td className="py-1.5 capitalize text-mute">{d}</td>
                      {g.stars[d].map((n, i) => <td key={i} className="py-1.5 text-right tabular-nums">{"★".repeat(i + 1)} {n}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-mute">in {g.unit}</p>
            </div>
          </div>
        </div>
        {!STATIC && <BoardPreview title="Top scores" sub="Best single round this week" q={{ period: "week", game: g.id, limit: 8 }} href={`/leaderboard?game=${g.id}`} />}
      </section>

      {more.length > 0 && (
        <section className="mt-16">
          <h2 className="font-display text-2xl font-bold">Pairs well with</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{more.map((x, i) => <GameCard key={x.id} g={x} index={i} />)}</div>
        </section>
      )}
    </main>
  );
}
