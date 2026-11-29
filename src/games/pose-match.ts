"use client";
import type { Diff } from "./catalog";
import { dist } from "@/lib/engine/math";
import type { Body, GameModule, Vec } from "@/lib/engine/types";

/** Targets: [elbow, palm] for the screen-left and screen-right arm, in torso units from each shoulder. */
type Shape = { name: string; l: [Vec, Vec]; r: [Vec, Vec] };
const SHAPES: Shape[] = [
  { name: "T shape", l: [{ x: -0.55, y: 0 }, { x: -1.1, y: 0 }], r: [{ x: 0.55, y: 0 }, { x: 1.1, y: 0 }] },
  { name: "Y shape", l: [{ x: -0.4, y: -0.4 }, { x: -0.8, y: -0.85 }], r: [{ x: 0.4, y: -0.4 }, { x: 0.8, y: -0.85 }] },
  { name: "Goal post", l: [{ x: -0.6, y: 0 }, { x: -0.6, y: -0.6 }], r: [{ x: 0.6, y: 0 }, { x: 0.6, y: -0.6 }] },
  { name: "Rocket", l: [{ x: -0.15, y: -0.55 }, { x: -0.05, y: -1.1 }], r: [{ x: 0.15, y: -0.55 }, { x: 0.05, y: -1.1 }] },
  { name: "Wave left", l: [{ x: -0.4, y: -0.4 }, { x: -0.8, y: -0.85 }], r: [{ x: 0.1, y: 0.55 }, { x: 0.15, y: 1.0 }] },
  { name: "Wave right", l: [{ x: -0.1, y: 0.55 }, { x: -0.15, y: 1.0 }], r: [{ x: 0.4, y: -0.4 }, { x: 0.8, y: -0.85 }] },
  { name: "Airplane", l: [{ x: -0.55, y: 0.15 }, { x: -1.05, y: 0.35 }], r: [{ x: 0.55, y: -0.15 }, { x: 1.05, y: -0.35 }] },
];
const TUNE: Record<Diff, { tol: number; hold: number; limit: number }> = {
  easy: { tol: 0.5, hold: 0.5, limit: 8 },
  medium: { tol: 0.4, hold: 0.7, limit: 7 },
  hard: { tol: 0.32, hold: 0.9, limit: 6 },
};

function targets(b: Body, s: Shape) {
  const ls = b.pts[11].x < b.pts[12].x ? b.pts[11] : b.pts[12];
  const rs = b.pts[11].x < b.pts[12].x ? b.pts[12] : b.pts[11];
  const t = b.torso;
  const at = (o: Vec, v: Vec) => ({ x: o.x + v.x * t, y: o.y + v.y * t });
  return { ls, rs, le: at(ls, s.l[0]), lh: at(ls, s.l[1]), re: at(rs, s.r[0]), rh: at(rs, s.r[1]) };
}

const game: GameModule = {
  backdrop: "camera",
  create(ctx0) {
    const T = TUNE[ctx0.diff];
    const rng = ctx0.rng(91);
    const st = ctx0.players.map(() => ({ shape: Math.floor(rng() * SHAPES.length), since: 0, hold: 0, match: 0, done: 0, fastest: Infinity }));
    const next = (i: number, clock: number) => {
      const s = st[i]; let k = s.shape;
      while (k === s.shape) k = Math.floor(rng() * SHAPES.length);
      s.shape = k; s.since = clock; s.hold = 0;
    };

    return {
      update(ctx) {
        ctx.players.forEach((p, i) => {
          const s = st[i], b = p.body;
          if (s.since === 0) s.since = ctx.clock;
          if (!b || !p.present) { s.match = 0; return; }
          const tg = targets(b, SHAPES[s.shape]);
          const elbows = b.elbows, hands = b.hands;
          const err = Math.max(dist(elbows[0].pos, tg.le), dist(hands[0].pos, tg.lh), dist(elbows[1].pos, tg.re), dist(hands[1].pos, tg.rh)) / b.torso;
          s.match = Math.max(0, 1 - err / (T.tol * 2));
          s.hold = err < T.tol ? s.hold + ctx.dt : Math.max(0, s.hold - ctx.dt * 2);
          const took = ctx.clock - s.since;
          if (s.hold >= T.hold) {
            const pts = 10 + Math.max(0, Math.round((T.limit - took) * 2));
            ctx.score(i, pts, { x: b.shoulderC.x, y: b.head.pos.y - b.torso * 0.6 }, `${SHAPES[s.shape].name}! +${pts}`);
            ctx.sfx("star"); ctx.stage.fx.burst(b.shoulderC.x, b.shoulderC.y, { count: 20, speed: 400 * ctx.stage.obj, size: 8 * ctx.stage.obj, color: ["#34d399", "#fde047"], shape: "star" });
            s.done++; s.fastest = Math.min(s.fastest, took);
            next(i, ctx.clock);
            ctx.say(SHAPES[st[i].shape].name);
          } else if (took > T.limit) {
            ctx.sfx("miss"); next(i, ctx.clock);
          }
          ctx.stat(i, "Shapes matched", s.done);
          ctx.stat(i, "Fastest", Number.isFinite(s.fastest) ? `${s.fastest.toFixed(1)}s` : "–");
        });
      },
      draw(ctx) {
        const { g, ui } = ctx.stage;
        ctx.players.forEach((p, i) => {
          const s = st[i], b = p.body, shape = SHAPES[s.shape];
          const cx = (p.zone.x0 + p.zone.x1) / 2;
          g.font = `900 ${46 * ui}px ui-rounded, system-ui`; g.textAlign = "center"; g.fillStyle = "#fff";
          g.strokeStyle = "rgba(0,0,0,.4)"; g.lineWidth = 8; g.strokeText(`Make a ${shape.name}`, cx, ctx.stage.H - 60 * ui); g.fillText(`Make a ${shape.name}`, cx, ctx.stage.H - 60 * ui);
          const left = Math.max(0, TUNE[ctx.diff].limit - (ctx.clock - s.since));
          g.fillStyle = "rgba(255,255,255,.3)"; g.fillRect(cx - 150 * ui, ctx.stage.H - 30 * ui, 300 * ui, 10 * ui);
          g.fillStyle = "#34d399"; g.fillRect(cx - 150 * ui, ctx.stage.H - 30 * ui, 300 * ui * (left / TUNE[ctx.diff].limit), 10 * ui);
          if (!b) return;
          const t = targets(b, shape);
          const col = `hsl(${120 * s.match} 85% 60%)`;
          g.lineCap = "round"; g.lineWidth = b.torso * 0.22; g.strokeStyle = col; g.globalAlpha = 0.55;
          g.beginPath(); g.moveTo(t.ls.x, t.ls.y); g.lineTo(t.le.x, t.le.y); g.lineTo(t.lh.x, t.lh.y);
          g.moveTo(t.rs.x, t.rs.y); g.lineTo(t.re.x, t.re.y); g.lineTo(t.rh.x, t.rh.y); g.stroke();
          g.globalAlpha = 1;
          if (s.hold > 0) {
            g.strokeStyle = "#fde047"; g.lineWidth = 10 * ui;
            g.beginPath(); g.arc(b.head.pos.x, b.head.pos.y, b.head.r * 1.3, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * s.hold) / TUNE[ctx.diff].hold); g.stroke();
          }
        });
      },
      ai(i, ctx) {
        const b = ctx.players[i].body;
        if (!b) return {};
        const t = targets(b, SHAPES[st[i].shape]);
        return ctx.clock - st[i].since < 0.8 ? {} : { hands: [t.lh, t.rh] };
      },
    };
  },
};
export default game;
