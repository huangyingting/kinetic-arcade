"use client";
import type { Diff } from "./catalog";
import { NEON, bar, cue, font, ring } from "@/lib/engine/draw";
import { clamp, ease } from "@/lib/engine/math";
import type { GameModule } from "@/lib/engine/types";

/** depth: required shoulder drop in torso lengths. Tempo: seconds down / up / pause at top. */
const TUNE: Record<Diff, { depth: number; down: number; up: number; top: number }> = {
  easy: { depth: 0.3, down: 1.6, up: 1.0, top: 0.6 },
  medium: { depth: 0.45, down: 1.8, up: 0.9, top: 0.5 },
  hard: { depth: 0.6, down: 2.0, up: 0.9, top: 0.4 },
};
const CONTROLLED = 0.7; // s of descent to count as controlled

type Grade = "perfect" | "good" | "shallow" | "none";
const GRADE: Record<Grade, { pts: number; label: string; color: string }> = {
  perfect: { pts: 5, label: "PERFECT", color: NEON.lime },
  good: { pts: 3, label: "GOOD · slow the descent", color: NEON.cyan },
  shallow: { pts: 1, label: "SHALLOW · go deeper", color: NEON.amber },
  none: { pts: 0, label: "Too shallow", color: "rgba(255,255,255,.7)" },
};

const game: GameModule = {
  backdrop: "camera",
  create(ctx0) {
    const T = TUNE[ctx0.diff], cycle = T.down + T.up + T.top;
    const rng = ctx0.rng(61);
    const st = ctx0.players.map(() => ({
      phase: "top" as "top" | "down", t0: 0, bottom: 0, tBottom: 0,
      reps: 0, perfect: 0, streak: 0, depthSum: 0, controlled: 0, last: null as Grade | null, lastAt: -9,
      stand: NaN, depth: 0,
    }));
    const aiPlan = { cycle: -1, k: 1, rush: false };

    const pacer = (clock: number) => {
      const p = clock % cycle;
      if (p < T.down) return { name: "DOWN", k: p / T.down, depth: p / T.down };
      if (p < T.down + T.up) return { name: "UP", k: (p - T.down) / T.up, depth: 1 - (p - T.down) / T.up };
      return { name: "READY", k: (p - T.down - T.up) / T.top, depth: 0 };
    };

    return {
      update(ctx) {
        ctx.players.forEach((p, i) => {
          const s = st[i], b0 = p.body;
          // Written every tick so the results card is complete even with zero reps.
          ctx.stat(i, "Reps", s.reps);
          ctx.stat(i, "Perfect reps", s.perfect);
          ctx.stat(i, "Avg depth", s.reps ? `${Math.round((s.depthSum / s.reps) * 100)}%` : "–");
          ctx.stat(i, "Controlled", s.reps ? `${Math.round((s.controlled / s.reps) * 100)}%` : "–");
          if (!b0 || !p.present) return;
          // Own standing baseline (the rig's generic one re-adapts during long, slow reps).
          // It follows the shoulders only near the top, and snaps up quickly if the player rises above it.
          const y = b0.shoulderC.y;
          if (Number.isNaN(s.stand)) s.stand = y;
          const d0 = (y - s.stand) / b0.torso;
          if (d0 < 0) s.stand += (y - s.stand) * ease(ctx.dt, 6);
          else if (d0 < 0.08) s.stand += (y - s.stand) * ease(ctx.dt, 1.5);
          const L = (s.depth = (y - s.stand) / b0.torso);
          if (s.phase === "top" && L > 0.12) { s.phase = "down"; s.t0 = ctx.clock; s.bottom = L; s.tBottom = ctx.clock; }
          if (s.phase !== "down") return;
          if (L > s.bottom + 0.01) { s.bottom = L; s.tBottom = ctx.clock; }
          if (L > 0.08) return;
          s.phase = "top";
          if (s.bottom < 0.2 * (T.depth / 0.45)) return; // a wobble, not a rep
          const r = s.bottom / T.depth, descent = s.tBottom - s.t0;
          const grade: Grade = r >= 1 ? (descent >= CONTROLLED ? "perfect" : "good") : r >= 0.7 ? "shallow" : "none";
          s.last = grade; s.lastAt = ctx.clock;
          const b = b0, at = { x: b.shoulderC.x, y: b.head.pos.y - b.torso * 0.8 };
          if (grade === "none") { ctx.stage.fx.text(GRADE.none.label, at.x, at.y, GRADE.none.color, 40 * ctx.stage.ui); ctx.sfx("miss"); return; }
          s.reps++; s.depthSum += Math.min(1.3, r); if (descent >= CONTROLLED) s.controlled++;
          s.streak = grade === "perfect" ? s.streak + 1 : 0;
          if (grade === "perfect") s.perfect++;
          const bonus = s.streak >= 3 ? 1 : 0;
          ctx.score(i, GRADE[grade].pts + bonus, at, `${GRADE[grade].label.split(" ·")[0]} +${GRADE[grade].pts + bonus}`);
          ctx.sfx(grade === "perfect" ? "rep" : "hit");
          if (s.reps % 5 === 0) ctx.say(`${s.reps}`);
        });
      },

      draw(ctx) {
        const { g, H, ui } = ctx.stage;
        const pc = pacer(ctx.clock);
        ctx.players.forEach((p, i) => {
          const s = st[i], b = p.body, zc = (p.zone.x0 + p.zone.x1) / 2;
          // Rep counter.
          g.save(); g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = NEON.white;
          g.font = font(800, 120 * ui); g.fillText(String(s.reps), p.zone.x0 + 40 * ui, H - 120 * ui);
          g.font = font(700, 26 * ui); g.fillStyle = "rgba(255,255,255,.6)"; g.fillText("REPS", p.zone.x0 + 44 * ui, H - 84 * ui);
          g.restore();

          if (b) {
            // Depth target line: where the shoulders need to drop to.
            const home = Number.isNaN(s.stand) ? b.shoulderC.y : s.stand, yT = home + T.depth * b.torso;
            const k = clamp(s.depth / T.depth, 0, 1.3), hit = k >= 1;
            g.save(); g.setLineDash([16, 12]); g.lineWidth = 4 * ui; g.strokeStyle = hit ? NEON.lime : "rgba(198,255,61,.55)";
            g.beginPath(); g.moveTo(b.shoulderC.x - b.torso * 1.1, yT); g.lineTo(b.shoulderC.x + b.torso * 1.1, yT); g.stroke(); g.restore();
            cue(g, "DEPTH", b.shoulderC.x + b.torso * 1.25, yT, 22 * ui, hit ? NEON.lime : "rgba(198,255,61,.8)", "left");
            // Vertical gauge.
            const gx = p.zone.x1 - 70 * ui, gy = H * 0.22, gh = H * 0.5;
            g.save(); g.translate(gx, gy + gh); g.rotate(-Math.PI / 2);
            bar(g, 0, -12 * ui, gh, 24 * ui, k / 1.3, hit ? NEON.lime : NEON.amber); g.restore();
            g.fillStyle = "#fff"; g.fillRect(gx - 20 * ui, gy + gh - gh / 1.3, 40 * ui, 3 * ui);
          }

          // Tempo pacer.
          const pr = { x: zc, y: H - 92 * ui };
          ring(g, pr, 46 * ui, "rgba(255,255,255,.15)", 8 * ui);
          ring(g, pr, 46 * ui, pc.name === "DOWN" ? NEON.amber : pc.name === "UP" ? NEON.lime : NEON.cyan, 8 * ui, 16 * ui, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pc.k);
          cue(g, pc.name, zc, pr.y, 24 * ui);
          if (s.last && ctx.clock - s.lastAt < 1.2) cue(g, GRADE[s.last].label, zc, H * 0.12, 44 * ui, GRADE[s.last].color);
          else if (s.streak >= 3) cue(g, `${s.streak} perfect in a row`, zc, H * 0.12, 36 * ui, NEON.lime);
        });
      },

      ai(_i, ctx) {
        const n = Math.floor(ctx.clock / cycle);
        if (n !== aiPlan.cycle) { aiPlan.cycle = n; const r = rng(); aiPlan.k = r < 0.1 ? 0.8 : 1.2; aiPlan.rush = r > 0.9; }
        const p = ctx.clock % cycle;
        let d: number;
        if (aiPlan.rush) d = p < 0.45 ? p / 0.45 : p < 0.45 + T.up ? 1 - (p - 0.45) / T.up : 0;
        else d = pacer(ctx.clock).depth;
        return { depth: T.depth * aiPlan.k * clamp(d, 0, 1) };
      },
    };
  },
};
export default game;
