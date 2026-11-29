"use client";
import type { Diff } from "./catalog";
import { len, segDist } from "@/lib/engine/math";
import type { GameCtx, GameModule, Vec } from "@/lib/engine/types";

interface Fruit { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; kind: number; bomb: boolean; owner: number; gone: boolean }
interface Half { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; kind: number; side: 1 | -1; life: number }

const KINDS = [
  { skin: "#16a34a", flesh: "#ef4444", seed: "#111" }, // melon
  { skin: "#f97316", flesh: "#fdba74", seed: "#fff7ed" }, // orange
  { skin: "#facc15", flesh: "#fef9c3", seed: "#a16207" }, // lemon
  { skin: "#7c3aed", flesh: "#e9d5ff", seed: "#4c1d95" }, // plum
  { skin: "#dc2626", flesh: "#fef3c7", seed: "#78350f" }, // apple
];
const TUNE: Record<Diff, { every: number; bomb: number; minSpeed: number }> = {
  easy: { every: 1.1, bomb: 0.08, minSpeed: 2.2 },
  medium: { every: 0.85, bomb: 0.13, minSpeed: 2.8 },
  hard: { every: 0.65, bomb: 0.18, minSpeed: 3.3 },
};

const game: GameModule = {
  backdrop: "camera",
  create(ctx0) {
    const T = TUNE[ctx0.diff];
    let fruits: Fruit[] = [];
    let halves: Half[] = [];
    const rng = ctx0.players.map((_, i) => ctx0.rng(11 + i));
    const timers = ctx0.players.map(() => 0.6);
    const prev: (Vec | null)[][] = ctx0.players.map(() => [null, null]);
    const stroke = ctx0.players.map(() => ({ n: 0, at: -1, pos: { x: 0, y: 0 } }));
    const st = ctx0.players.map(() => ({ thrown: 0, cut: 0, bombs: 0, maxCombo: 0 }));
    let aiSide = 1, aiFlip = 0;

    const spawn = (ctx: GameCtx, i: number) => {
      const { H, obj } = ctx.stage, z = ctx.players[i].zone, r = rng[i];
      const w = z.x1 - z.x0, x = z.x0 + w * (0.2 + r() * 0.6);
      const bomb = r() < T.bomb * (0.6 + ctx.heat);
      fruits.push({ x, y: H + 60 * obj, vx: (z.x0 + w / 2 - x) * (0.5 + r() * 0.6), vy: -(H * (1.3 + r() * 0.25)), // peaks ~60–85% up the screen, where hands swing
        r: (bomb ? 48 : 56 + r() * 16) * obj, rot: 0, vr: (r() - 0.5) * 6, kind: Math.floor(r() * KINDS.length), bomb, owner: i, gone: false });
      if (!bomb) st[i].thrown++;
    };

    const chop = (ctx: GameCtx, f: Fruit, dir: Vec, i: number) => {
      f.gone = true;
      const l = len(dir) || 1, nx = -dir.y / l, ny = dir.x / l, sp = 260 * ctx.stage.obj;
      for (const side of [1, -1] as const)
        halves.push({ x: f.x, y: f.y, vx: f.vx * 0.3 + nx * sp * side, vy: f.vy * 0.3 + ny * sp * side, r: f.r, rot: Math.atan2(dir.y, dir.x), vr: side * 4, kind: f.kind, side, life: 1.4 });
      ctx.stage.fx.burst(f.x, f.y, { count: 14, speed: 380 * ctx.stage.obj, size: 9 * ctx.stage.obj, color: KINDS[f.kind].flesh, gravity: true });
      ctx.sfx("slice");
      ctx.score(i, 10, { x: f.x, y: f.y - f.r * 1.4 });
      st[i].cut++;
      const s = stroke[i];
      if (ctx.clock - s.at < 0.3) s.n++; else s.n = 1;
      s.at = ctx.clock; s.pos = { x: f.x, y: f.y };
    };

    return {
      update(ctx) {
        const { H, obj } = ctx.stage, g = 1500 * obj;
        ctx.players.forEach((_, i) => {
          timers[i] -= ctx.dt;
          if (timers[i] <= 0) { spawn(ctx, i); timers[i] = T.every * (1 - 0.3 * ctx.heat) * (0.7 + rng[i]() * 0.6); }
          const s = stroke[i];
          if (s.n >= 2 && ctx.clock - s.at > 0.3) {
            const bonus = s.n * 5;
            ctx.score(i, bonus, { x: s.pos.x, y: s.pos.y - 90 * obj }, `${s.n}× combo +${bonus}`);
            ctx.sfx("star");
            st[i].maxCombo = Math.max(st[i].maxCombo, s.n);
            s.n = 0;
          }
        });
        for (const f of fruits) { f.x += f.vx * ctx.dt; f.y += f.vy * ctx.dt; f.vy += g * ctx.dt; f.rot += f.vr * ctx.dt; if (f.y > H + 200 * obj && f.vy > 0) f.gone = true; }
        for (const h of halves) { h.x += h.vx * ctx.dt; h.y += h.vy * ctx.dt; h.vy += g * ctx.dt; h.rot += h.vr * ctx.dt; h.life -= ctx.dt; }

        // Hit test: the segment the palm travelled this tick, gated by speed.
        for (const p of ctx.players) {
          const b = p.body;
          if (!b || !p.present) { prev[p.index] = [null, null]; continue; }
          b.hands.forEach((h, k) => {
            const from = prev[p.index][k] ?? h.pos, to = h.pos;
            prev[p.index][k] = h.ok ? { ...to } : null;
            if (!h.ok) return;
            const speed = len(h.vel) / Math.max(40, b.torso);
            for (const f of fruits) {
              if (f.gone || f.owner !== p.index) continue;
              const hit = segDist(f, from, to).d < f.r + h.r * 0.4;
              if (!hit) continue;
              if (f.bomb) {
                f.gone = true; st[p.index].bombs++;
                ctx.stage.fx.burst(f.x, f.y, { count: 26, speed: 520 * obj, size: 12 * obj, color: ["#1e293b", "#f97316", "#fde047"] });
                ctx.stage.fx.ring(f.x, f.y, f.r * 2, "#f97316", 10);
                ctx.sfx("bomb"); ctx.score(p.index, -15, { x: f.x, y: f.y - f.r * 1.6 }, "Bomb! −15");
              } else if (speed >= T.minSpeed) {
                chop(ctx, f, { x: to.x - from.x || h.vel.x, y: to.y - from.y || h.vel.y }, p.index);
              }
            }
          });
        }
        fruits = fruits.filter((f) => !f.gone);
        halves = halves.filter((h) => h.life > 0);
        ctx.players.forEach((_, i) => {
          const s = st[i];
          ctx.stat(i, "Accuracy", s.thrown ? `${Math.round((s.cut / s.thrown) * 100)}%` : "–");
          ctx.stat(i, "Best combo", s.maxCombo);
          ctx.stat(i, "Bombs hit", s.bombs);
        });
      },
      draw(ctx) {
        const g = ctx.stage.g;
        for (const h of halves) {
          const k = KINDS[h.kind];
          g.save(); g.translate(h.x, h.y); g.rotate(h.rot); g.globalAlpha = Math.min(1, h.life * 2);
          g.beginPath(); g.arc(0, 0, h.r, h.side > 0 ? 0 : Math.PI, h.side > 0 ? Math.PI : Math.PI * 2); g.closePath();
          g.fillStyle = k.skin; g.fill();
          g.beginPath(); g.arc(0, 0, h.r * 0.86, h.side > 0 ? 0 : Math.PI, h.side > 0 ? Math.PI : Math.PI * 2); g.closePath();
          g.fillStyle = k.flesh; g.fill();
          g.restore();
        }
        for (const f of fruits) {
          g.save(); g.translate(f.x, f.y); g.rotate(f.rot);
          if (f.bomb) {
            g.fillStyle = "#1e293b"; g.beginPath(); g.arc(0, 0, f.r, 0, Math.PI * 2); g.fill();
            g.strokeStyle = "#a16207"; g.lineWidth = f.r * 0.12; g.beginPath(); g.moveTo(0, -f.r); g.quadraticCurveTo(f.r * 0.3, -f.r * 1.4, f.r * 0.5, -f.r * 1.3); g.stroke();
            g.fillStyle = ctx.clock % 0.3 < 0.15 ? "#fde047" : "#f97316"; g.beginPath(); g.arc(f.r * 0.5, -f.r * 1.3, f.r * 0.15, 0, Math.PI * 2); g.fill();
            g.fillStyle = "#ef4444"; g.font = `900 ${f.r * 0.9}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("✕", 0, 0);
          } else {
            const k = KINDS[f.kind];
            g.fillStyle = k.skin; g.beginPath(); g.arc(0, 0, f.r, 0, Math.PI * 2); g.fill();
            g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(-f.r * 0.35, -f.r * 0.35, f.r * 0.28, f.r * 0.18, -0.7, 0, Math.PI * 2); g.fill();
            g.fillStyle = "#15803d"; g.beginPath(); g.ellipse(f.r * 0.15, -f.r * 1.02, f.r * 0.28, f.r * 0.12, -0.5, 0, Math.PI * 2); g.fill();
          }
          g.restore();
        }
      },
      ai(i, ctx) {
        const b = ctx.players[i].body;
        if (!b) return {};
        let best: Fruit | null = null, bd = Infinity;
        for (const f of fruits) {
          if (f.gone || f.owner !== i || f.bomb || f.y > b.hipC.y + b.torso * 0.2 || f.y < b.head.pos.y - b.torso * 1.2) continue;
          const d = Math.abs(f.vy) + Math.abs(f.x - b.shoulderC.x);
          if (d < bd) { bd = d; best = f; }
        }
        if (!best) return {};
        if (ctx.clock - aiFlip > 0.3) { aiFlip = ctx.clock; aiSide = -aiSide; }
        const tgt = { x: best.x + aiSide * b.torso * 0.7, y: best.y + best.vy * 0.05 };
        // Don't swing through a bomb on the way.
        const danger = fruits.some((f) => f.bomb && !f.gone && f.owner === i && segDist(f, { x: best.x - b.torso * 0.7, y: best.y }, { x: best.x + b.torso * 0.7, y: best.y }).d < f.r * 1.6);
        return danger ? {} : { hand: tgt };
      },
      dispose() { fruits = []; halves = []; },
    };
  },
};
export default game;
