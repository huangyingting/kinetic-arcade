"use client";
import type { Diff } from "./catalog";
import { NEON, cue, disc, font, glow, ring } from "@/lib/engine/draw";
import { clamp, dist, segDist } from "@/lib/engine/math";
import { TORSO_M, handSpeed } from "@/lib/engine/moves";
import type { Body, GameCtx, GameModule, Vec } from "@/lib/engine/types";

/** A pad to strike. `at` is the beat time it should be hit. */
interface Pad { x: number; y: number; r: number; at: number; born: number; hand: 0 | 1; owner: number; state: "live" | "hit" | "miss"; perfect: boolean; fade: number }
interface Strike { owner: number; at: number; warned: number; done: boolean }

const TUNE: Record<Diff, { bpm: number; every: number; double: number; minSpeed: number; guard: number }> = {
  easy: { bpm: 92, every: 2, double: 0, minSpeed: 1.8, guard: 0 },
  medium: { bpm: 100, every: 1, double: 0.08, minSpeed: 2.3, guard: 9 },
  hard: { bpm: 122, every: 1, double: 0.18, minSpeed: 2.8, guard: 6.5 },
};
/** Pad spots in torso units from the shoulder centre: [x, y, hand]. */
const SPOTS: [number, number, 0 | 1][] = [
  [-0.95, -0.45, 0], [-1.05, 0.1, 0], [-0.55, -0.85, 0],
  [0.95, -0.45, 1], [1.05, 0.1, 1], [0.55, -0.85, 1],
];
const PERFECT = 0.11; // ± seconds
const LATE = 0.32;

const game: GameModule = {
  backdrop: "camera",
  create(ctx0) {
    const T = TUNE[ctx0.diff];
    let pads: Pad[] = [];
    let strikes: Strike[] = [];
    let beat = 0, beatPos = 0, flash = 0;
    // One stream per player with the same seed: in versus, both get the same pads and strikes.
    const rngs = ctx0.players.map(() => ctx0.rng(13));
    const prev: (Vec | null)[][] = ctx0.players.map(() => [null, null]);
    const st = ctx0.players.map((_, i) => ({ thrown: 0, hit: 0, perfect: 0, combo: 0, best: 0, peak: 0, blocks: 0, hurt: 0, nextGuard: 6 + rngs[i]() * 4, lastSpot: -1 }));
    const bpm = (heat: number) => T.bpm * (1 + 0.14 * heat);
    const lead = (heat: number) => (2 * 60) / bpm(heat);
    const mult = (combo: number) => Math.min(3, 1 + Math.floor(combo / 8) * 0.5);

    const spawn = (ctx: GameCtx, i: number) => {
      const b = ctx.players[i].body;
      if (!b) return;
      const s = st[i], rng = rngs[i];
      let k = Math.floor(rng() * SPOTS.length);
      if (k === s.lastSpot) k = (k + 1 + Math.floor(rng() * (SPOTS.length - 1))) % SPOTS.length;
      s.lastSpot = k;
      const add = (spot: [number, number, 0 | 1]) => {
        pads.push({ x: b.shoulderC.x + spot[0] * b.torso, y: b.shoulderC.y + spot[1] * b.torso, r: b.torso * 0.3,
          at: ctx.clock + lead(ctx.heat), born: ctx.clock, hand: spot[2], owner: i, state: "live", perfect: false, fade: 0 });
        s.thrown++;
      };
      add(SPOTS[k]);
      if (rng() < T.double * (0.5 + ctx.heat)) add(SPOTS[(k + 3) % SPOTS.length]); // mirror pad: both fists
    };

    const guarded = (b: Body) => b.hands.every((h) => h.ok && dist(h.pos, b.head.pos) < b.torso * 0.75);

    return {
      update(ctx) {
        const { obj, ui } = ctx.stage;
        // Beat clock: integrates a tempo that rises through the round.
        beatPos += (ctx.dt * bpm(ctx.heat)) / 60;
        if (Math.floor(beatPos) > beat) {
          beat = Math.floor(beatPos);
          ctx.sfx("beat");
          if (beat % T.every === 0) ctx.players.forEach((p, i) => p.present && spawn(ctx, i));
        }
        flash = Math.max(0, flash - ctx.dt * 3);

        // Guard strikes.
        if (T.guard) ctx.players.forEach((p, i) => {
          const s = st[i];
          if (ctx.clock > s.nextGuard && p.present) {
            s.nextGuard = ctx.clock + T.guard * (0.8 + rngs[i]() * 0.5);
            strikes.push({ owner: i, at: ctx.clock + 1.3, warned: ctx.clock, done: false });
            ctx.sfx("laser");
          }
        });
        for (const k of strikes) {
          if (k.done || ctx.clock < k.at) continue;
          k.done = true;
          const p = ctx.players[k.owner], b = p.body, s = st[k.owner];
          const at = b ? { x: b.head.pos.x, y: b.head.pos.y - b.torso * 0.7 } : { x: (p.zone.x0 + p.zone.x1) / 2, y: ctx.stage.H * 0.3 };
          if (b && guarded(b)) { s.blocks++; ctx.score(k.owner, 40, at, "BLOCKED +40"); ctx.sfx("hit"); ctx.stage.fx.ring(at.x, at.y + b.torso * 0.7, b.head.r * 1.6, NEON.cyan, 10 * obj); }
          else { s.hurt++; s.combo = 0; flash = 1; ctx.score(k.owner, -30, at, "HIT −30"); ctx.sfx("bomb"); }
        }
        strikes = strikes.filter((k) => !k.done);

        // Pad hit tests: palm segment this tick, gated by speed and timing window.
        for (const p of ctx.players) {
          const b = p.body;
          if (!b || !p.present) { prev[p.index] = [null, null]; continue; }
          b.hands.forEach((h, k) => {
            const from = prev[p.index][k] ?? h.pos, to = h.pos;
            prev[p.index][k] = h.ok ? { ...to } : null;
            if (!h.ok) return;
            const speed = handSpeed(b, k as 0 | 1);
            for (const pad of pads) {
              if (pad.state !== "live" || pad.owner !== p.index) continue;
              const dt = ctx.clock - pad.at;
              if (dt < -lead(ctx.heat) * 0.55) continue; // too early: still flying in
              if (segDist(pad, from, to).d > pad.r + h.r * 0.35) continue;
              if (speed < T.minSpeed) continue;
              const s = st[p.index];
              pad.state = "hit"; pad.perfect = Math.abs(dt) <= PERFECT;
              s.hit++; s.combo++; s.best = Math.max(s.best, s.combo); s.peak = Math.max(s.peak, speed * TORSO_M);
              if (pad.perfect) s.perfect++;
              const pts = Math.round((pad.perfect ? 60 : 35) * mult(s.combo));
              ctx.score(p.index, pts, { x: pad.x, y: pad.y - pad.r * 1.6 }, pad.perfect ? `PERFECT +${pts}` : `+${pts}`);
              ctx.sfx(pad.perfect ? "perfect" : "hit");
              ctx.stage.fx.burst(pad.x, pad.y, { count: pad.perfect ? 22 : 12, speed: 520 * obj, size: 7 * obj, color: pad.perfect ? [NEON.lime, NEON.white] : [pad.hand ? NEON.cyan : NEON.pink, NEON.white] });
              ctx.stage.fx.ring(pad.x, pad.y, pad.r, pad.perfect ? NEON.lime : NEON.white, 8 * ui);
              if (s.combo > 0 && s.combo % 8 === 0) { ctx.say(`${s.combo} combo`); }
            }
          });
        }
        for (const pad of pads) {
          if (pad.state === "live" && ctx.clock - pad.at > LATE) {
            pad.state = "miss"; const s = st[pad.owner]; s.combo = 0;
            ctx.stage.fx.text("miss", pad.x, pad.y, "rgba(255,255,255,.6)", 30 * ui);
          }
          if (pad.state !== "live") pad.fade += ctx.dt * 4;
        }
        pads = pads.filter((p) => p.fade < 1);
        st.forEach((s, i) => {
          ctx.stat(i, "Accuracy", s.thrown ? `${Math.round((s.hit / s.thrown) * 100)}%` : "–");
          ctx.stat(i, "Peak speed", s.peak ? `${s.peak.toFixed(1)} m/s` : "–");
          ctx.stat(i, "Best combo", s.best);
          ctx.stat(i, "Perfects", s.perfect);
          if (T.guard) ctx.stat(i, "Blocks", `${s.blocks}/${s.blocks + s.hurt}`);
        });
      },

      draw(ctx) {
        const { g, W, H, ui } = ctx.stage;
        // Beat pulse vignette.
        const ph = beatPos % 1, pulse = Math.max(0, 1 - ph * 4);
        if (pulse > 0) {
          const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.95);
          v.addColorStop(0, "rgba(255,61,154,0)"); v.addColorStop(1, `rgba(255,61,154,${0.18 * pulse})`);
          g.fillStyle = v; g.fillRect(0, 0, W, H);
        }
        if (flash > 0) { g.fillStyle = `rgba(255,40,40,${0.35 * flash})`; g.fillRect(0, 0, W, H); }

        for (const pad of pads) {
          const col = pad.hand ? NEON.cyan : NEON.pink;
          g.save(); g.globalAlpha = 1 - pad.fade;
          const k = clamp((pad.at - ctx.clock) / lead(ctx.heat), 0, 1); // 1 → 0 as the beat lands
          if (pad.state === "live") {
            const grow = clamp((ctx.clock - pad.born) / 0.18, 0, 1);
            disc(g, pad, pad.r * grow, "rgba(10,12,24,.55)");
            ring(g, pad, pad.r * grow, col, 7 * ui, 18 * ui);
            ring(g, pad, pad.r * 0.55 * grow, col, 3 * ui);
            ring(g, pad, pad.r * (1 + k * 1.6), Math.abs(ctx.clock - pad.at) < PERFECT ? NEON.lime : "rgba(255,255,255,.8)", 4 * ui);
            g.font = font(800, pad.r * 0.55); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = col;
            g.fillText(pad.hand ? "R" : "L", pad.x, pad.y);
          } else if (pad.state === "hit") {
            disc(g, pad, pad.r * (1 + pad.fade * 0.6), pad.perfect ? NEON.lime : col, 30 * ui);
          }
          g.restore();
        }

        for (const k of strikes) {
          const p = ctx.players[k.owner], b = p.body;
          const left = clamp((k.at - ctx.clock) / (k.at - k.warned), 0, 1);
          const blink = Math.sin(ctx.clock * 30) > 0;
          g.save(); g.strokeStyle = NEON.red; g.lineWidth = 14 * ui; glow(g, NEON.red, 30 * ui); g.globalAlpha = blink ? 0.9 : 0.4;
          g.strokeRect(p.zone.x0 + 8, 8, p.zone.x1 - p.zone.x0 - 16, H - 16); g.restore();
          const cx = b ? b.head.pos.x : (p.zone.x0 + p.zone.x1) / 2, cy = b ? b.head.pos.y - b.torso * 0.85 : H * 0.25;
          cue(g, "GUARD UP!", cx, cy, 64 * ui, NEON.red);
          if (b) ring(g, b.head.pos, b.head.r * 1.5, NEON.red, 8 * ui, 20 * ui, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
        }

        ctx.players.forEach((p, i) => {
          const s = st[i], m = mult(s.combo);
          if (s.combo >= 3) cue(g, `${s.combo} COMBO${m > 1 ? `  ×${m}` : ""}`, (p.zone.x0 + p.zone.x1) / 2, H - 60 * ui, 44 * ui, m > 1 ? NEON.lime : NEON.white);
        });
      },

      ai(i, ctx) {
        const b = ctx.players[i].body;
        if (!b) return {};
        const guard: [Vec, Vec] = [
          { x: b.head.pos.x - b.torso * 0.22, y: b.head.pos.y + b.torso * 0.15 },
          { x: b.head.pos.x + b.torso * 0.22, y: b.head.pos.y + b.torso * 0.15 },
        ];
        if (strikes.some((k) => k.owner === i && k.at - ctx.clock < 0.8)) return { hands: guard };
        const want: [Vec | null, Vec | null] = [guard[0], guard[1]];
        for (const pad of pads) {
          if (pad.owner !== i || pad.state !== "live") continue;
          const eta = pad.at - ctx.clock;
          if (eta > 0.22 || eta < -LATE) continue;
          // Punch *through* the pad so the fist is still fast when it arrives.
          const sh = b.shoulderC;
          want[pad.hand] = { x: pad.x + (pad.x - sh.x) * 0.45, y: pad.y + (pad.y - sh.y) * 0.45 };
        }
        return { hands: want };
      },
      dispose() { pads = []; strikes = []; },
    };
  },
};
export default game;
