import Link from "next/link";
import { TAG_LABEL, type GameMeta } from "@/games/catalog";

export function GameCard({ g }: { g: GameMeta }) {
  return (
    <Link href={`/game/${g.id}`} className="card group flex flex-col gap-3 transition hover:-translate-y-1 hover:shadow-lg">
      <div className="grid aspect-video place-items-center rounded-2xl text-6xl" style={{ background: `${g.color}22` }}>
        <span className="transition group-hover:scale-125">{g.emoji}</span>
      </div>
      <h3 className="text-lg font-black">{g.name}</h3>
      <p className="text-sm text-ink/70">{g.short}</p>
      <p className="mt-auto text-xs font-bold text-ink/50">
        Ages {g.age}–{g.ageMax} · {g.intensity} activity · {g.tags.map((t) => TAG_LABEL[t]).join(" / ")}
      </p>
    </Link>
  );
}
