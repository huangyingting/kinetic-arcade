"use client";
import type { Diff } from "./catalog";
import { NEON, cue, glow } from "@/lib/engine/draw";
import { clamp, ease } from "@/lib/engine/math";
import type { GameCtx, GameModule } from "@/lib/engine/types";

type Kind = "low" | "high" | "left" | "right"; // left/right = which half the wall blocks
interface Gate { z: number; kind: Kind; owner: number; judged: boolean; ok: boolean }

const TUNE: Record<Diff, { travel: number; every: number; walls: number }> = {
  easy: { travel: 2.3, every: 2.4, walls: 0.2 },
  medium: { travel: 1.95, every: 1.85, walls: 0.34 },
  hard: { travel: 1.6, every: 1.45, walls: 0.42 },
};
const CUE: Record<Kind, string> = { low: "JUMP", high: "DUCK", left: "STEP →", right: "← STEP" };

const game: GameModule = {
  backdrop: "scene",
  create(ctx0) {
    const T = TUNE[ctx0.diff];
    let gates: Gate[] = [];
    // Same seed per player: in versus, both lanes get the identical gate sequence.
    const rng = ctx0.players.map(() => ctx0.rng(47));
    const timers = ctx0.players.map(() => 0.8);
    const lastJump = ctx0.players.map(() => -10);
    const base = ctx0.players.map(() => NaN);
    const st = ctx0.players.map(() => ({ cleared: 0, hit: 0, streak: 0, best: 0, dist: 0, lastKind: "" as Kind | "", shake: 0 }));
    let t = 0;

    const travel = (heat: number) => T.travel * (1 - 0.2 * heat);
    const mult = (s: number) => Math.min(3, 1 + Math.floor(s / 8) * 0.5);
    const offset = (ctx: GameCtx, i: number) => {
      const b = ctx.players[i].body;
      return b && !Number.isNaN(base[i]) ? (b.shoulderC.x - base[i]) / b.torso : 0;
    };

    return {
      update(ctx) {
        t += ctx.dt;
        ctx.players.forEach((p, i) => {
          const s = st[i], b = p.body;
          s.shake = Math.max(0, s.shake - ctx.dt * 3);
          if (p.events.has("jump")) lastJump[i] = ctx.clock;
          // Centre line: re-centres slowly between walls so drifting players aren't punished.
          if (b) {
            if (Number.isNaN(base[i])) base[i] = b.shoulderC.x;
            const wallNear = gates.some((g) => g.owner === i && !g.judged && (g.kind === "left" || g.kind === "right") && g.z < 0.8);
            if (!wallNear) base[i] += (b.shoulderC.x - base[i]) * ease(ctx.dt, 0.35);
          }
          s.dist += ctx.dt * 8 * (1 + 0.4 * ctx.heat);
          timers[i] -= ctx.dt;
          if (timers[i] <= 0) {
            timers[i] = T.every * (1 - 0.25 * ctx.heat) * (0.85 + rng[i]() * 0.3);
            let kind: Kind = rng[i]() < T.walls ? (rng[i]() < 0.5 ? "left" : "right") : rng[i]() < 0.5 ? "low" : "high";
            if (kind === s.lastKind && rng[i]() < 0.5) kind = kind === "low" ? "high" : kind === "high" ? "low" : kind === "left" ? "right" : "left";
            s.lastKind = kind;
            gates.push({ z: 1, kind, owner: i, judged: false, ok: false });
          }
        });

        for (const g of gates) {
          g.z -= ctx.dt / travel(ctx.heat);
          if (g.judged || g.z > 0) continue;
          g.judged = true;
          const p = ctx.players[g.owner], s = st[g.owner], off = offset(ctx, g.owner);
          g.ok = g.kind === "low" ? p.lift < -0.12 || ctx.clock - lastJump[g.owner] < 0.5
            : g.kind === "high" ? p.lift > 0.28
            : g.kind === "left" ? off > 0.4 : off < -0.4;
          const at = { x: (p.zone.x0 + p.zone.x1) / 2, y: ctx.stage.H * 0.28 };
          if (g.ok) {
            s.cleared++; s.streak++; s.best = Math.max(s.best, s.streak);
            const pts = Math.round(10 * mult(s.streak));
            ctx.score(g.owner, pts, at, s.streak % 8 === 0 ? `STREAK ${s.streak}! ×${mult(s.streak)}` : `+${pts}`);
            ctx.sfx(s.streak % 8 === 0 ? "star" : "whoosh");
          } else {
            s.hit++; s.streak = 0; s.shake = 1;
            ctx.stage.fx.text(g.kind === "low" ? "JUMP!" : g.kind === "high" ? "DUCK!" : "STEP!", at.x, at.y, NEON.red, 60 * ctx.stage.ui);
            ctx.sfx("bomb");
          }
        }
        gates = gates.filter((g) => g.z > -0.25);
        st.forEach((s, i) => {
          ctx.stat(i, "Gates cleared", `${s.cleared}/${s.cleared + s.hit}`);
          ctx.stat(i, "Best streak", s.best);
          ctx.stat(i, "Distance", `${Math.round(s.dist)} m`);
        });
      },

      draw(ctx) {
        const { g, H, ui } = ctx.stage;
        ctx.players.forEach((p, i) => {
          const s = st[i], b = p.body, z0 = p.zone.x0, z1 = p.zone.x1, zc = (z0 + z1) / 2, zw = z1 - z0;
          const shake = s.shake * 14 * ui * Math.sin(t * 60);
          const vp = { x: zc + shake, y: H * 0.42 };
          const floorY = b ? Math.max(b.feet[0].pos.y, b.feet[1].pos.y) + b.torso * 0.05 : H * 0.95;
          const torso = b ? b.torso : H * 0.22;
          const lowY = floorY - torso * 0.55, highY = b ? b.head.pos.y + torso * 0.25 : H * 0.25;
          const proj = (x: number, y: number, z: number) => { const k = 1 / (1 + Math.max(-0.2, z) * 6); return { x: vp.x + (x - vp.x) * k, y: vp.y + (y - vp.y) * k, k }; };

          // Tunnel rails.
          g.save(); g.strokeStyle = "rgba(61,245,255,.22)"; g.lineWidth = 2;
          for (const [x, y] of [[z0, floorY], [z1, floorY], [z0, 0], [z1, 0]]) { const f = proj(x, y, 1); g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(x, y); g.stroke(); }
          for (let k = 0; k < 6; k++) {
            const z = 1 - ((t * 0.9 + k / 6) % 1), a = proj(z0, floorY, z), c = proj(z1, floorY, z);
            g.globalAlpha = 0.5 * (1 - z); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(c.x, c.y); g.stroke();
          }
          g.restore();

          // Gates, far to near.
          for (const gt of gates.filter((x) => x.owner === i).sort((a, b) => b.z - a.z)) {
            const col = gt.judged ? (gt.ok ? NEON.lime : NEON.red) : gt.kind === "low" ? NEON.amber : gt.kind === "high" ? NEON.pink : NEON.cyan;
            const alpha = clamp(1.2 - gt.z, 0, 1) * (gt.z < 0 ? clamp(1 + gt.z * 4, 0, 1) : 1);
            g.save(); g.globalAlpha = alpha; glow(g, col, 26 * ui); g.strokeStyle = col; g.lineCap = "round";
            if (gt.kind === "low" || gt.kind === "high") {
              const y = gt.kind === "low" ? lowY : highY;
              const a = proj(z0 + zw * 0.04, y, gt.z), c = proj(z1 - zw * 0.04, y, gt.z);
              g.lineWidth = Math.max(3, 18 * ui * a.k);
              g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(c.x, c.y); g.stroke();
              g.lineWidth = Math.max(2, 5 * ui * a.k); g.strokeStyle = "#fff"; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(c.x, c.y); g.stroke();
              // Emitters.
              g.fillStyle = col;
              for (const e of [a, c]) { g.beginPath(); g.arc(e.x, e.y, Math.max(3, 16 * ui * a.k), 0, Math.PI * 2); g.fill(); }
            } else {
              const xa = gt.kind === "left" ? z0 : zc + zw * 0.02, xb = gt.kind === "left" ? zc - zw * 0.02 : z1;
              const tl = proj(xa, 0, gt.z), br = proj(xb, floorY, gt.z);
              g.fillStyle = `${col}33`; g.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
              g.lineWidth = Math.max(2, 8 * ui * tl.k); g.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
              // Hatching.
              g.lineWidth = Math.max(1, 3 * ui * tl.k); g.globalAlpha = alpha * 0.5; g.beginPath();
              for (let x = tl.x; x < br.x + (br.y - tl.y); x += 40 * ui * tl.k) { g.moveTo(x, tl.y); g.lineTo(x - (br.y - tl.y) * 0.5, br.y); }
              g.save(); g.beginPath(); g.rect(tl.x, tl.y, br.x - tl.x, br.y - tl.y); g.clip(); g.stroke(); g.restore();
            }
            g.restore();
            if (!gt.judged && gt.z < 0.6) cue(g, CUE[gt.kind], gt.kind === "left" ? zc + zw * 0.27 : gt.kind === "right" ? zc - zw * 0.27 : zc - zw * 0.28, H * 0.3, (56 + (0.6 - gt.z) * 50) * ui, col);
          }

          // Centre marker + lean indicator for wall gates.
          if (b && !Number.isNaN(base[i])) {
            const off = clamp(offset(ctx, i), -1.5, 1.5);
            g.save(); g.strokeStyle = "rgba(255,255,255,.35)"; g.setLineDash([8, 10]); g.lineWidth = 2;
            g.beginPath(); g.moveTo(base[i], floorY - 6); g.lineTo(base[i], floorY + 24 * ui); g.stroke(); g.setLineDash([]);
            g.fillStyle = Math.abs(off) > 0.4 ? NEON.cyan : "rgba(255,255,255,.6)";
            g.beginPath(); g.arc(base[i] + off * torso, floorY + 10 * ui, 9 * ui, 0, Math.PI * 2); g.fill(); g.restore();
          }
          if (s.streak >= 3) cue(g, `×${mult(s.streak)}  ${s.streak} streak`, zc, H - 44 * ui, 36 * ui, mult(s.streak) > 1 ? NEON.lime : NEON.white);
        });
      },

      ai(i, ctx) {
        const next = gates.filter((g) => g.owner === i && !g.judged).sort((a, b) => a.z - b.z)[0];
        const recent = gates.find((g) => g.owner === i && g.judged && g.z > -0.08 && (g.kind === "left" || g.kind === "right"));
        const tr = travel(ctx.heat);
        if (recent) return { shift: recent.kind === "left" ? 1.1 : -1.1 };
        if (!next) return {};
        const eta = next.z * tr;
        if (next.kind === "low") return { jump: eta < 0.2 };
        if (next.kind === "high") return { squat: eta < 0.55 };
        return { shift: eta < 1.0 ? (next.kind === "left" ? 1.1 : -1.1) : 0 };
      },
      dispose() { gates = []; },
    };
  },
};
export default game;
