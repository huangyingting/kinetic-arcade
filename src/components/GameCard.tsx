import Link from "next/link";
import { INTENSITY, TAG_LABEL, kcalFor, type GameMeta } from "@/games/catalog";
import { GameArt, IntensityBars } from "./GameArt";

export function GameCard({ g, index = 0 }: { g: GameMeta; index?: number }) {
  return (
    <Link
      href={`/game/${g.id}`}
      className="group relative flex animate-rise flex-col overflow-hidden rounded-3xl border border-line bg-panel/80 transition duration-300 hover:-translate-y-1 hover:border-white/20"
      style={{ animationDelay: `${index * 60}ms`, boxShadow: `0 30px 60px -40px ${g.accent[0]}` }}
    >
      <div className="relative aspect-[16/9] overflow-hidden">
        <GameArt g={g} className="h-full w-full transition duration-500 group-hover:scale-105" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {g.tags.filter((t) => t !== "versus").map((t) => <span key={t} className="chip !bg-black/50 !text-fg">{TAG_LABEL[t]}</span>)}
        </div>
        {g.duo && <span className="chip absolute right-3 top-3 !bg-black/50 !text-fg">2P</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="font-display text-xl font-bold">{g.name}</h3>
        <p className="text-sm leading-relaxed text-mute">{g.short}</p>
        <div className="mt-auto flex items-center gap-4 pt-3 text-xs text-mute">
          <span className="flex items-center gap-1.5"><IntensityBars level={g.intensity} color={g.accent[0]} /> {INTENSITY[g.intensity]}</span>
          <span>{Math.round(g.duration / 6) / 10} min</span>
          <span>~{kcalFor(g, g.duration)} kcal</span>
          <span className="ml-auto font-semibold text-fg opacity-0 transition group-hover:opacity-100">Play →</span>
        </div>
      </div>
    </Link>
  );
}
