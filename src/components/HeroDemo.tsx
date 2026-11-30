"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GAMES } from "@/games/catalog";
import { LOADERS } from "@/games/loaders";
import { GameRunner } from "@/lib/engine/runner";
import { GameArt } from "./GameArt";

/**
 * Landing-page hero: the demo bot plays each real game in turn through the
 * real engine (muted, short rounds). Pauses when scrolled out of view and
 * falls back to static art for reduced-motion users.
 */
export function HeroDemo() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [k, setK] = useState(0);
  const [visible, setVisible] = useState(true);
  const [still, setStill] = useState(false);
  const g = GAMES[k % GAMES.length];

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setStill(mq.matches);
    sync(); mq.addEventListener("change", sync);
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 });
    if (canvas.current) io.observe(canvas.current);
    return () => { mq.removeEventListener("change", sync); io.disconnect(); };
  }, []);

  useEffect(() => {
    if (still || !visible || !canvas.current) return;
    let runner: GameRunner | null = null, timer: ReturnType<typeof setTimeout> | undefined, dead = false;
    void LOADERS[g.id]().then(({ default: mod }) => {
      if (dead || !canvas.current) return;
      runner = new GameRunner({
        canvas: canvas.current, video: null, vision: null, module: mod, diff: "medium", players: 1, demo: true, showSkeleton: true,
        meta: { ...g, duration: 14 }, seed: 7 + k, muted: true,
        onPhase: () => {}, onFinish: () => { timer = setTimeout(() => setK((x) => x + 1), 1200); },
      });
      runner.start();
    });
    return () => { dead = true; clearTimeout(timer); runner?.dispose(); };
  }, [g, k, still, visible]);

  return (
    <div className="relative">
      <div className="absolute -inset-8 -z-10 rounded-[3rem] opacity-60 blur-3xl transition-colors duration-700" style={{ background: `radial-gradient(closest-side, ${g.accent[0]}55, transparent)` }} />
      <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-black shadow-2xl">
        <div className="relative aspect-video">
          {still ? <GameArt g={g} className="h-full w-full" /> : <canvas ref={canvas} className="h-full w-full" />}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/80 to-transparent p-4">
            <div>
              <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-lime">
                <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-lime" /> Live engine demo
              </p>
              <p className="font-display text-lg font-bold">{g.name}</p>
            </div>
            <Link href={`/play/${g.id}?demo=1`} className="pointer-events-auto chip !bg-white/10 !text-fg hover:!bg-white/20">Watch full round</Link>
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-center gap-2">
        {GAMES.map((x, i) => (
          <button key={x.id} aria-label={`Show ${x.name}`} aria-pressed={i === k % GAMES.length} onClick={() => setK(i)}
            className={`h-1.5 rounded-full transition-all ${i === k % GAMES.length ? "w-8" : "w-3 bg-white/20 hover:bg-white/40"}`}
            style={i === k % GAMES.length ? { background: x.accent[0] } : undefined} />
        ))}
      </div>
    </div>
  );
}
