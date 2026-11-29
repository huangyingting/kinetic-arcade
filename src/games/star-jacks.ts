"use client";
import { drawStar } from "@/lib/engine/fx";
import type { GameModule } from "@/lib/engine/types";

interface Star { x: number; y: number; r: number; born: number; owner: number }

/** Every completed jumping jack lights a star; stars join into constellations. */
const game: GameModule = {
  backdrop: "scene",
  create(ctx0) {
    const stars: Star[] = [];
    const rng = ctx0.players.map((_, i) => ctx0.rng(51 + i));
    const counts = ctx0.players.map(() => ({ n: 0, lastAt: -10, bestRun: 0, run: 0 }));
    const dust = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random() * 0.75, a: Math.random() }));
    const cheers = ["Great jack!", "Keep going!", "Super!", "You're a star!"];

    return {
      update(ctx) {
        const { H, obj } = ctx.stage;
        for (const p of ctx.players) {
          if (!p.events.has("jack")) continue;
          const c = counts[p.index], r = rng[p.index];
          c.run = ctx.clock - c.lastAt < 2 ? c.run + 1 : 1;
          c.bestRun = Math.max(c.bestRun, c.run);
          c.lastAt = ctx.clock; c.n++;
          const z = p.zone, w = z.x1 - z.x0;
          const s = { x: z.x0 + w * (0.08 + r() * 0.84), y: H * (0.06 + r() * 0.42), r: (16 + r() * 14) * obj, born: ctx.clock, owner: p.index };
          stars.push(s);
          ctx.score(p.index, 1, { x: s.x, y: s.y + 40 * obj });
          ctx.stage.fx.burst(s.x, s.y, { count: 12, speed: 220 * obj, size: 6 * obj, color: ["#fde047", "#fff"], shape: "star" });
          ctx.sfx("star");
          if (c.n % 10 === 0) ctx.say(cheers[(c.n / 10) % cheers.length]);
        }
        counts.forEach((c, i) => { ctx.stat(i, "Jumping jacks", c.n); ctx.stat(i, "Longest streak", c.bestRun); });
      },
      draw(ctx) {
        const { g, W, H } = ctx.stage;
        for (const d of dust) {
          g.globalAlpha = 0.3 + 0.3 * Math.sin(ctx.clock * 2 + d.a * 10);
          g.fillStyle = "#fff"; g.fillRect(d.x * W, d.y * H, 2, 2);
        }
        g.globalAlpha = 1;
        g.fillStyle = "#14532d"; g.fillRect(0, H * 0.93, W, H * 0.07);
        ctx.players.forEach((_, i) => {
          const mine = stars.filter((s) => s.owner === i);
          g.strokeStyle = "rgba(253,224,71,.35)"; g.lineWidth = 2;
          g.beginPath();
          mine.forEach((s, k) => (k ? g.lineTo(s.x, s.y) : g.moveTo(s.x, s.y)));
          g.stroke();
        });
        for (const s of stars) {
          const age = ctx.clock - s.born, k = Math.min(1, age * 3);
          const tw = 1 + 0.12 * Math.sin(ctx.clock * 4 + s.x);
          g.fillStyle = "#fde047"; g.shadowColor = "#fde047"; g.shadowBlur = 20;
          drawStar(g, s.x, s.y, s.r * k * tw, s.r * 0.45 * k * tw, 5);
          g.shadowBlur = 0;
        }
      },
      ai: () => ({ jack: true }),
    };
  },
};
export default game;
