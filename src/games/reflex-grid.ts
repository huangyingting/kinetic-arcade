"use client";
import type { Diff } from "./catalog";
import { NEON, cue, disc, font, ring } from "@/lib/engine/draw";
import { clamp, dist, ease } from "@/lib/engine/math";
import type { GameModule, Vec } from "@/lib/engine/types";

/** Node layout in torso units from the shoulder centre (an arc around the upper body). */
const NODES: Vec[] = [
  { x: -1.15, y: -0.05 }, { x: -0.95, y: -0.6 }, { x: -0.45, y: -0.88 },
  { x: 0.45, y: -0.88 }, { x: 0.95, y: -0.6 }, { x: 1.15, y: -0.05 },
  { x: -0.8, y: 0.5 }, { x: 0.8, y: 0.5 },
];
const TUNE: Record<Diff, { timeout: number; decoy: number; double: number; gap: [number, number] }> = {
  easy: { timeout: 2.2, decoy: 0, double: 0, gap: [0.6, 1.3] },
  medium: { timeout: 1.7, decoy: 0.25, double: 0.1, gap: [0.45, 1.1] },
  hard: { timeout: 1.35, decoy: 0.4, double: 0.2, gap: [0.35, 0.9] },
};

interface Lit { node: number; kind: "go" | "decoy"; at: number; done: boolean }
interface Grid { ax: number; ay: number; t: number; ok: boolean }

const game: GameModule = {
  backdrop: "camera",
  create(ctx0) {
    const T = TUNE[ctx0.diff];
    // Same seed per player so versus rounds light the same sequence.
    const rngs = ctx0.players.map(() => ctx0.rng(29));
    const grid: Grid[] = ctx0.players.map(() => ({ ax: 0, ay: 0, t: 1, ok: false }));
    const lit: Lit[][] = ctx0.players.map(() => []);
    const wait = ctx0.players.map(() => 0.8);
    const st = ctx0.players.map(() => ({ hits: 0, missed: 0, decoys: 0, rts: [] as number[], best: Infinity }));
    const aiDelay = ctx0.players.map(() => 0.3);

    const pos = (i: number, n: number): Vec => ({ x: grid[i].ax + NODES[n].x * grid[i].t, y: grid[i].ay + NODES[n].y * grid[i].t });

    return {
      update(ctx) {
        const { ui, obj } = ctx.stage;
        ctx.players.forEach((p, i) => {
          const b = p.body, gr = grid[i];
          if (!b || !p.present) return;
          // The grid follows the player loosely so it stays reachable without jittering.
          const k = gr.ok ? ease(ctx.dt, 2) : 1;
          gr.ax += (b.shoulderC.x - gr.ax) * k; gr.ay += (b.shoulderC.y - gr.ay) * k; gr.t += (b.torso - gr.t) * k; gr.ok = true;
          const s = st[i], L = lit[i], r = gr.t * 0.3, rng = rngs[i];

          if (!L.some((l) => !l.done)) {
            wait[i] -= ctx.dt;
            if (wait[i] <= 0) {
              // Light nodes that no hand is already resting on.
              const free = NODES.map((_, n) => n).filter((n) => b.hands.every((h) => dist(h.pos, pos(i, n)) > r * 2.2));
              const pick = () => free.splice(Math.floor(rng() * free.length), 1)[0];
              lit[i] = [];
              if (free.length) lit[i].push({ node: pick(), kind: "go", at: ctx.clock, done: false });
              if (free.length && rng() < T.double * (0.5 + ctx.heat)) lit[i].push({ node: pick(), kind: "go", at: ctx.clock, done: false });
              if (free.length && rng() < T.decoy * (0.6 + ctx.heat * 0.6)) lit[i].push({ node: pick(), kind: "decoy", at: ctx.clock, done: false });
              aiDelay[i] = 0.24 + rng() * 0.18;
              ctx.sfx("tick");
            }
          }

          for (const l of lit[i]) {
            if (l.done) continue;
            const at = pos(i, l.node);
            const touched = b.hands.some((h) => h.ok && dist(h.pos, at) < r + h.r * 0.45);
            const age = ctx.clock - l.at;
            if (touched && l.kind === "go") {
              l.done = true;
              const ms = Math.round(age * 1000);
              s.hits++; s.rts.push(ms); s.best = Math.min(s.best, ms);
              const pts = clamp(Math.round(160 - ms / 7), 25, 140);
              ctx.score(i, pts, { x: at.x, y: at.y - r * 1.8 }, `${ms} ms`);
              ctx.stage.fx.burst(at.x, at.y, { count: 14, speed: 420 * obj, size: 6 * obj, color: [NEON.lime, NEON.white] });
              ctx.stage.fx.ring(at.x, at.y, r, NEON.lime, 8 * ui);
              ctx.sfx(ms < 450 ? "perfect" : "hit");
            } else if (touched && l.kind === "decoy") {
              l.done = true; s.decoys++;
              ctx.score(i, -60, { x: at.x, y: at.y - r * 1.8 }, "DECOY −60");
              ctx.stage.fx.ring(at.x, at.y, r, NEON.red, 10 * ui); ctx.sfx("miss");
            } else if (age > T.timeout) {
              l.done = true;
              if (l.kind === "go") { s.missed++; ctx.stage.fx.text("too slow", at.x, at.y, "rgba(255,255,255,.6)", 30 * ui); }
            }
          }
          // Decoys expire with the last target.
          if (lit[i].length && lit[i].every((l) => l.done || l.kind === "decoy")) {
            lit[i] = [];
            wait[i] = T.gap[0] + rng() * (T.gap[1] - T.gap[0]);
          }
          const avg = s.rts.length ? Math.round(s.rts.reduce((a, b) => a + b, 0) / s.rts.length) : 0;
          ctx.stat(i, "Avg reaction", avg ? `${avg} ms` : "–");
          ctx.stat(i, "Best reaction", Number.isFinite(s.best) ? `${s.best} ms` : "–");
          ctx.stat(i, "Hits", s.hits);
          ctx.stat(i, "Missed", s.missed);
          if (T.decoy) ctx.stat(i, "Decoys hit", s.decoys);
        });
      },

      draw(ctx) {
        const { g, ui } = ctx.stage;
        ctx.players.forEach((p, i) => {
          const gr = grid[i];
          if (!gr.ok) return;
          const r = gr.t * 0.3;
          NODES.forEach((_, n) => {
            const at = pos(i, n), l = lit[i].find((x) => x.node === n && !x.done);
            if (!l) { disc(g, at, r, "rgba(8,10,22,.45)"); ring(g, at, r, "rgba(255,255,255,.28)", 3 * ui); return; }
            const age = ctx.clock - l.at, k = clamp(1 - age / TUNE[ctx.diff].timeout, 0, 1);
            if (l.kind === "go") {
              disc(g, at, r, "rgba(198,255,61,.35)", 30 * ui);
              ring(g, at, r, NEON.lime, 7 * ui, 24 * ui);
              ring(g, at, r * 1.25, NEON.lime, 4 * ui, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
            } else {
              disc(g, at, r, "rgba(255,77,77,.3)", 20 * ui);
              ring(g, at, r, NEON.red, 6 * ui, 18 * ui);
              g.font = font(800, r); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = NEON.red; g.fillText("✕", at.x, at.y);
            }
          });
          const s = st[i];
          if (s.rts.length) {
            const last = s.rts[s.rts.length - 1];
            cue(g, `${last} ms`, (p.zone.x0 + p.zone.x1) / 2, ctx.stage.H - 56 * ui, 40 * ui, last < 450 ? NEON.lime : NEON.white);
          }
        });
      },

      ai(i, ctx) {
        const b = ctx.players[i].body;
        if (!b) return {};
        const go = lit[i].filter((l) => !l.done && l.kind === "go" && ctx.clock - l.at > aiDelay[i]);
        const rest: [Vec, Vec] = [
          { x: b.shoulderC.x - b.torso * 0.35, y: b.shoulderC.y + b.torso * 0.25 },
          { x: b.shoulderC.x + b.torso * 0.35, y: b.shoulderC.y + b.torso * 0.25 },
        ];
        const want: [Vec | null, Vec | null] = [rest[0], rest[1]];
        for (const l of go) { const at = pos(i, l.node); want[at.x < b.shoulderC.x ? 0 : 1] = at; }
        return { hands: want };
      },
    };
  },
};
export default game;
