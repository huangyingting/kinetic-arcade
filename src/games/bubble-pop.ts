"use client";
import type { Diff } from "./catalog";
import { dist } from "@/lib/engine/math";
import type { GameModule } from "@/lib/engine/types";

interface Bubble { x: number; y: number; r: number; vy: number; phase: number; gold: boolean; owner: number; gone: boolean; hue: number }

const TUNE: Record<Diff, { every: number; rise: number }> = {
  easy: { every: 1.0, rise: 110 },
  medium: { every: 0.8, rise: 150 },
  hard: { every: 0.6, rise: 190 },
};

const game: GameModule = {
  backdrop: "camera",
  create(ctx0) {
    const T = TUNE[ctx0.diff];
    let bubbles: Bubble[] = [];
    const rng = ctx0.players.map((_, i) => ctx0.rng(31 + i));
    const timers = ctx0.players.map(() => 0.2);
    const popped = ctx0.players.map(() => ({ n: 0, gold: 0, missed: 0 }));

    return {
      update(ctx) {
        const { H, obj } = ctx.stage;
        ctx.players.forEach((p, i) => {
          timers[i] -= ctx.dt;
          if (timers[i] > 0) return;
          timers[i] = T.every * (1 - 0.3 * ctx.heat) * (0.7 + rng[i]() * 0.6);
          const z = p.zone, w = z.x1 - z.x0, r = rng[i];
          bubbles.push({ x: z.x0 + w * (0.15 + r() * 0.7), y: H + 80 * obj, r: (55 + r() * 30) * obj, vy: T.rise * (0.8 + r() * 0.4) * obj,
            phase: r() * 6, gold: r() < 0.12, owner: i, gone: false, hue: Math.floor(r() * 360) });
        });
        for (const b of bubbles) {
          b.y -= b.vy * ctx.dt; b.phase += ctx.dt * 2; b.x += Math.sin(b.phase) * 40 * obj * ctx.dt;
          if (b.y < -b.r) { b.gone = true; popped[b.owner].missed++; }
        }
        for (const p of ctx.players) {
          if (!p.body || !p.present) continue;
          for (const h of p.body.hands) {
            if (!h.ok) continue;
            for (const b of bubbles) {
              if (b.gone || b.owner !== p.index || dist(b, h.pos) > b.r + h.r * 0.5) continue;
              b.gone = true;
              const pts = b.gold ? 3 : 1;
              popped[p.index].n++; if (b.gold) popped[p.index].gold++;
              ctx.score(p.index, pts, { x: b.x, y: b.y - b.r }, b.gold ? "+3 ✨" : "+1");
              ctx.stage.fx.burst(b.x, b.y, { count: 10, speed: 260 * obj, size: 7 * obj, color: b.gold ? "#fde047" : `hsl(${b.hue} 90% 80%)` });
              ctx.stage.fx.ring(b.x, b.y, b.r, "#ffffffaa", 4);
              ctx.sfx("pop");
            }
          }
        }
        bubbles = bubbles.filter((b) => !b.gone);
        popped.forEach((s, i) => { ctx.stat(i, "Bubbles popped", s.n); ctx.stat(i, "Golden bubbles", s.gold); ctx.stat(i, "Floated away", s.missed); });
      },
      draw(ctx) {
        const g = ctx.stage.g;
        for (const b of bubbles) {
          const grd = g.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.1, b.x, b.y, b.r);
          grd.addColorStop(0, "rgba(255,255,255,.85)");
          grd.addColorStop(0.6, b.gold ? "rgba(253,224,71,.45)" : `hsla(${b.hue},90%,75%,.25)`);
          grd.addColorStop(1, b.gold ? "rgba(234,179,8,.8)" : `hsla(${b.hue},90%,70%,.6)`);
          g.fillStyle = grd; g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
          g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 3; g.stroke();
        }
      },
      ai(i, ctx) {
        const body = ctx.players[i].body;
        if (!body) return {};
        let best: Bubble | null = null, bd = Infinity;
        for (const b of bubbles) {
          if (b.owner !== i || b.y > ctx.stage.H * 0.9 || b.y < body.head.pos.y - body.torso) continue;
          const d = dist(b, body.shoulderC) - (b.gold ? 200 : 0);
          if (d < bd) { bd = d; best = b; }
        }
        return best ? { hand: { x: best.x, y: best.y - best.vy * 0.15 } } : {};
      },
    };
  },
};
export default game;
