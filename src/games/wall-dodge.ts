"use client";
import type { Diff } from "./catalog";
import type { GameModule } from "@/lib/engine/types";

interface Wall { x: number; kind: "low" | "high"; owner: number; judged: boolean; ok: boolean }

const TUNE: Record<Diff, { speed: number; gap: number }> = {
  easy: { speed: 380, gap: 2.6 },
  medium: { speed: 480, gap: 2.1 },
  hard: { speed: 580, gap: 1.7 },
};

/** Walls slide in from the right; jump the low ones, squat under the high ones. */
const game: GameModule = {
  backdrop: "scene",
  create(ctx0) {
    const T = TUNE[ctx0.diff];
    let walls: Wall[] = [];
    const rng = ctx0.players.map((_, i) => ctx0.rng(71 + i));
    const timers = ctx0.players.map(() => 1);
    const lastJump = ctx0.players.map(() => -10);
    const st = ctx0.players.map(() => ({ cleared: 0, hit: 0, streak: 0, best: 0 }));

    const bodyX = (i: number) => {
      const p = ctx0.players[i];
      return p.body?.shoulderC.x ?? (p.zone.x0 + p.zone.x1) / 2;
    };

    return {
      update(ctx) {
        const { obj } = ctx.stage, speed = T.speed * obj * (1 + 0.35 * ctx.heat);
        ctx.players.forEach((p, i) => {
          if (p.events.has("jump")) lastJump[i] = ctx.clock;
          timers[i] -= ctx.dt;
          if (timers[i] <= 0) {
            timers[i] = T.gap * (1 - 0.25 * ctx.heat) * (0.8 + rng[i]() * 0.4);
            walls.push({ x: p.zone.x1 + 40 * obj, kind: rng[i]() < 0.5 ? "low" : "high", owner: i, judged: false, ok: false });
            ctx.sfx("whoosh");
          }
        });
        for (const w of walls) {
          w.x -= speed * ctx.dt;
          const p = ctx.players[w.owner];
          if (w.judged || w.x > bodyX(w.owner)) continue;
          w.judged = true;
          const s = st[w.owner];
          w.ok = w.kind === "low" ? p.lift < -0.12 || ctx.clock - lastJump[w.owner] < 0.5 : p.lift > 0.22;
          const at = { x: bodyX(w.owner), y: ctx.stage.H * 0.35 };
          if (w.ok) {
            s.cleared++; s.streak++; s.best = Math.max(s.best, s.streak);
            ctx.score(w.owner, 1, at, s.streak >= 3 ? `${s.streak} in a row!` : "+1");
            ctx.sfx("star");
          } else {
            s.hit++; s.streak = 0;
            ctx.stage.fx.text(w.kind === "low" ? "Jump!" : "Squat!", at.x, at.y, "#f87171", 54 * ctx.stage.ui);
            ctx.sfx("miss");
          }
        }
        walls = walls.filter((w) => w.x > ctx.players[w.owner].zone.x0 - 120 * obj);
        st.forEach((s, i) => { ctx.stat(i, "Walls cleared", s.cleared); ctx.stat(i, "Bumped", s.hit); ctx.stat(i, "Best streak", s.best); });
      },
      draw(ctx) {
        const { g, W, H, obj } = ctx.stage;
        g.fillStyle = "#65a30d"; g.fillRect(0, H * 0.9, W, H * 0.1);
        for (const w of walls) {
          const ww = 70 * obj, col = w.judged ? (w.ok ? "#22c55e" : "#ef4444") : w.kind === "low" ? "#f59e0b" : "#8b5cf6";
          g.fillStyle = col; g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 4;
          if (w.kind === "low") {
            g.beginPath(); g.roundRect(w.x - ww / 2, H * 0.78, ww, H * 0.14, 10); g.fill(); g.stroke();
            label(g, "JUMP", w.x, H * 0.74, obj);
          } else {
            g.beginPath(); g.roundRect(w.x - ww / 2, 0, ww, H * 0.36, 10); g.fill(); g.stroke();
            label(g, "SQUAT", w.x, H * 0.4, obj);
          }
        }
      },
      ai(i, ctx) {
        const x = bodyX(i), speed = TUNE[ctx.diff].speed * ctx.stage.obj * (1 + 0.35 * ctx.heat);
        const next = walls.find((w) => w.owner === i && !w.judged);
        if (!next) return {};
        const eta = (next.x - x) / speed;
        if (next.kind === "low") return { jump: eta < 0.22 && eta > 0 };
        return { squat: eta < 0.45 };
      },
    };
  },
};

function label(g: CanvasRenderingContext2D, t: string, x: number, y: number, obj: number) {
  g.font = `900 ${34 * obj}px ui-rounded, system-ui`; g.textAlign = "center"; g.fillStyle = "#fff";
  g.strokeStyle = "rgba(0,0,0,.4)"; g.lineWidth = 6; g.strokeText(t, x, y); g.fillText(t, x, y);
}
export default game;
