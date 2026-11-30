"use client";
import type { Diff } from "./catalog";
import { NEON, cue, font, glow, kneeAngle, ring } from "@/lib/engine/draw";
import { clamp, dist } from "@/lib/engine/math";
import type { AiIntent, Body, GameModule, Vec } from "@/lib/engine/types";

type Legs = "stand" | "wide" | "tree" | "wideBent" | "bent";
/** Arms: [elbow, palm] for the screen-left / screen-right arm, torso units from each shoulder. */
interface Pose { name: string; cue: string; l: [Vec, Vec]; r: [Vec, Vec]; legs: Legs }
const up: [Vec, Vec] = [{ x: -0.1, y: -0.5 }, { x: -0.05, y: -1.05 }];
const POSES: Pose[] = [
  { name: "Mountain", cue: "Arms straight overhead, stand tall", l: up, r: mirror(up), legs: "stand" },
  { name: "Warrior II", cue: "Wide stance, arms long to the sides", l: [{ x: -0.55, y: 0 }, { x: -1.1, y: 0 }], r: [{ x: 0.55, y: 0 }, { x: 1.1, y: 0 }], legs: "wide" },
  { name: "Tree", cue: "Foot to the inside of your knee, palms together", l: [{ x: -0.35, y: 0.3 }, { x: 0.28, y: 0.25 }], r: [{ x: 0.35, y: 0.3 }, { x: -0.28, y: 0.25 }], legs: "tree" },
  { name: "Goddess", cue: "Wide, sink low, elbows bent like goal posts", l: [{ x: -0.6, y: 0 }, { x: -0.6, y: -0.6 }], r: [{ x: 0.6, y: 0 }, { x: 0.6, y: -0.6 }], legs: "wideBent" },
  { name: "Star", cue: "Feet wide, arms reaching up and out", l: [{ x: -0.4, y: -0.4 }, { x: -0.8, y: -0.85 }], r: [{ x: 0.4, y: -0.4 }, { x: 0.8, y: -0.85 }], legs: "wide" },
  { name: "Chair", cue: "Sit back into a chair, arms overhead", l: up, r: mirror(up), legs: "bent" },
];
function mirror(a: [Vec, Vec]): [Vec, Vec] { return [{ x: -a[0].x, y: a[0].y }, { x: -a[1].x, y: a[1].y }]; }

const TUNE: Record<Diff, { tol: number; still: number }> = {
  easy: { tol: 0.5, still: 0.9 },
  medium: { tol: 0.42, still: 0.7 },
  hard: { tol: 0.34, still: 0.55 },
};
const WINDOW = 12, SETTLE = 1.5, BREATH = 8;

function shoulders(b: Body) { return b.pts[11].x < b.pts[12].x ? [b.pts[11], b.pts[12]] : [b.pts[12], b.pts[11]]; }
function targets(b: Body, p: Pose) {
  const [ls, rs] = shoulders(b), t = b.torso;
  const at = (o: Vec, v: Vec) => ({ x: o.x + v.x * t, y: o.y + v.y * t });
  return { ls, rs, le: at(ls, p.l[0]), lh: at(ls, p.l[1]), re: at(rs, p.r[0]), rh: at(rs, p.r[1]) };
}
function legsOk(b: Body, legs: Legs) {
  const [ls, rs] = shoulders(b);
  const sw = dist(ls, rs), fw = Math.abs(b.feet[0].pos.x - b.feet[1].pos.x);
  const bent = Math.min(kneeAngle(b, 0), kneeAngle(b, 1)) < 150;
  const straight = Math.min(kneeAngle(b, 0), kneeAngle(b, 1)) > 155;
  const footLift = Math.abs(b.feet[0].pos.y - b.feet[1].pos.y) / b.torso;
  switch (legs) {
    case "stand": return straight && footLift < 0.25;
    case "wide": return fw > sw * 1.6 && footLift < 0.25;
    case "tree": return footLift > 0.35;
    case "wideBent": return fw > sw * 1.5 && bent;
    case "bent": return bent && footLift < 0.25;
  }
}
const LEG_HINT: Record<Legs, string> = { stand: "", wide: "feet wide", tree: "lift one foot", wideBent: "wide + knees bent", bent: "knees bent" };

const game: GameModule = {
  backdrop: "camera",
  create(ctx0) {
    const T = TUNE[ctx0.diff];
    const st = ctx0.players.map(() => ({ match: 0, held: 0, armsOk: false, legsOk: false, best: 0, poses: 0, stillSum: 0, stillN: 0, idx: -1, run: 0, tick: 0 }));
    let idx = 0, started = false;

    return {
      update(ctx) {
        const n = Math.floor(ctx.clock / WINDOW) % POSES.length, inWin = ctx.clock % WINDOW;
        if (n !== idx || !started) {
          started = true;
          // Close the previous pose window.
          st.forEach((s) => { if (s.held >= 5) s.poses++; s.held = 0; s.run = 0; });
          idx = n; ctx.say(POSES[n].name); ctx.sfx("chime");
        }
        const pose = POSES[idx];
        ctx.players.forEach((p, i) => {
          const s = st[i], b = p.body;
          // Written every tick so the results card is complete even for a round with no holds.
          ctx.stat(i, "Poses held", s.poses + (s.held >= 5 ? 1 : 0));
          ctx.stat(i, "Steadiness", s.stillN ? `${Math.round((s.stillSum / s.stillN) * 100)}%` : "–");
          ctx.stat(i, "Longest hold", `${s.best.toFixed(1)}s`);
          if (!b || !p.present) { s.match = 0; return; }
          const t = targets(b, pose);
          const err = Math.max(dist(b.elbows[0].pos, t.le), dist(b.hands[0].pos, t.lh), dist(b.elbows[1].pos, t.re), dist(b.hands[1].pos, t.rh)) / b.torso;
          s.armsOk = err < T.tol; s.legsOk = legsOk(b, pose.legs);
          s.match = clamp(1 - err / (T.tol * 2), 0, 1) * (s.legsOk ? 1 : 0.6);
          if (inWin < SETTLE || !s.armsOk || !s.legsOk) { s.run = 0; return; }
          const steady = clamp(1 - p.motion.energy / T.still, 0, 1);
          s.held += ctx.dt; s.run += ctx.dt; s.best = Math.max(s.best, s.run);
          s.stillSum += steady * ctx.dt; s.stillN += ctx.dt;
          ctx.score(i, (5 + 5 * steady) * ctx.dt);
          s.tick += ctx.dt;
          if (s.tick >= 3) { s.tick = 0; ctx.stage.fx.text(steady > 0.8 ? "steady ✦" : "hold…", b.shoulderC.x, b.head.pos.y - b.torso * 0.7, steady > 0.8 ? NEON.lime : NEON.white, 30 * ctx.stage.ui); }
        });
      },

      draw(ctx) {
        const { g, W, H, ui } = ctx.stage, pose = POSES[idx];
        const inWin = ctx.clock % WINDOW;
        ctx.players.forEach((p, i) => {
          const s = st[i], b = p.body;
          if (b) {
            const t = targets(b, pose), col = s.armsOk && s.legsOk ? NEON.lime : `hsl(${260 - 120 * s.match} 90% 65%)`;
            g.save(); g.lineCap = "round"; g.lineJoin = "round"; g.globalAlpha = 0.55; g.lineWidth = b.torso * 0.2; g.strokeStyle = col; glow(g, col, 24 * ui);
            g.beginPath(); g.moveTo(t.ls.x, t.ls.y); g.lineTo(t.le.x, t.le.y); g.lineTo(t.lh.x, t.lh.y);
            g.moveTo(t.rs.x, t.rs.y); g.lineTo(t.re.x, t.re.y); g.lineTo(t.rh.x, t.rh.y); g.stroke(); g.restore();
            if (s.held > 0) ring(g, b.head.pos, b.head.r * 1.4, NEON.lime, 6 * ui, 14 * ui, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(s.held / (WINDOW - SETTLE), 0, 1));
            if (!s.legsOk && LEG_HINT[pose.legs]) cue(g, LEG_HINT[pose.legs], b.hipC.x, b.hipC.y + b.torso * 0.5, 30 * ui, NEON.amber);
          }
        });

        // Pose card (top-left): pictogram + name + breathing ring.
        const cx = 120 * ui, cy = H * 0.36, R = 82 * ui;
        g.save(); g.fillStyle = "rgba(6,8,18,.6)"; g.beginPath(); g.roundRect(24 * ui, cy - 140 * ui, 300 * ui, 330 * ui, 24 * ui); g.fill(); g.restore();
        const breath = (Math.sin(((ctx.clock % BREATH) / BREATH) * Math.PI * 2 - Math.PI / 2) + 1) / 2;
        ring(g, { x: cx + 54 * ui, y: cy }, R * (0.75 + 0.25 * breath), "rgba(139,92,255,.75)", 4 * ui, 18 * ui);
        pictogram(g, pose, cx + 54 * ui, cy + 4 * ui, R * 0.42);
        cue(g, (ctx.clock % BREATH) < BREATH / 2 ? "inhale" : "exhale", cx + 54 * ui, cy + R + 22 * ui, 22 * ui, "rgba(214,92,255,.9)");
        cue(g, pose.name, cx + 54 * ui, cy - R - 26 * ui, 38 * ui, NEON.white);
        g.font = font(500, 19 * ui); g.fillStyle = "rgba(255,255,255,.7)"; g.textAlign = "center";
        wrap(g, pose.cue, cx + 54 * ui, cy + R + 58 * ui, 260 * ui, 24 * ui);
        // Window progress + up next.
        const left = WINDOW - inWin;
        g.save(); g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(0, H - 6 * ui, W, 6 * ui);
        g.fillStyle = NEON.violet; g.fillRect(0, H - 6 * ui, W * (inWin / WINDOW), 6 * ui); g.restore();
        if (left < 2.5) cue(g, `next: ${POSES[(idx + 1) % POSES.length].name}`, W / 2, H - 40 * ui, 30 * ui, "rgba(255,255,255,.85)");
        else if (inWin < SETTLE) cue(g, `get into ${pose.name}`, W / 2, H - 40 * ui, 34 * ui, NEON.violet);
      },

      ai(i, ctx) {
        const b = ctx.players[i].body;
        if (!b) return {};
        const pose = POSES[idx], inWin = ctx.clock % WINDOW;
        if (inWin < 1.1) return {};
        const t = targets(b, pose);
        const it: AiIntent = { hands: [t.lh, t.rh] };
        if (pose.legs === "wide") it.feet = "wide";
        if (pose.legs === "tree") it.feet = "tree";
        if (pose.legs === "wideBent") { it.feet = "wide"; it.depth = 0.5; }
        if (pose.legs === "bent") it.depth = 0.6;
        return it;
      },
    };
  },
};

/** Tiny stick figure of the target pose. */
function pictogram(g: CanvasRenderingContext2D, p: Pose, x: number, y: number, t: number) {
  const sh = 0.32, low = p.legs === "bent" || p.legs === "wideBent" ? 0.3 : 0;
  const L = { x: x - sh * t, y: y - t * 0.55 + low * t }, R = { x: x + sh * t, y: y - t * 0.55 + low * t };
  const hip = { x, y: y + t * 0.45 + low * t };
  const at = (o: Vec, v: Vec) => ({ x: o.x + v.x * t, y: o.y + v.y * t });
  const wide = p.legs === "wide" || p.legs === "wideBent" ? 0.75 : 0.25;
  const foot = y + t * 1.55;
  const knees = p.legs === "bent" ? [{ x: x - 0.35 * t, y: hip.y + 0.35 * t }, { x: x + 0.35 * t, y: hip.y + 0.35 * t }]
    : [{ x: x - wide * 0.6 * t, y: (hip.y + foot) / 2 }, { x: x + wide * 0.6 * t, y: (hip.y + foot) / 2 }];
  const feet = [{ x: x - wide * t, y: foot }, { x: x + wide * t, y: foot }];
  if (p.legs === "tree") { knees[1] = { x: x + 0.5 * t, y: hip.y + 0.45 * t }; feet[1] = { x: x + 0.05 * t, y: (hip.y + foot) / 2 + 0.05 * t }; }
  g.save(); g.strokeStyle = NEON.white; g.lineWidth = t * 0.16; g.lineCap = "round"; g.lineJoin = "round"; glow(g, NEON.violet, t * 0.4);
  g.beginPath();
  g.moveTo(L.x, L.y); g.lineTo(R.x, R.y);
  const neck = { x, y: L.y };
  g.moveTo(neck.x, neck.y); g.lineTo(hip.x, hip.y);
  const le = at(L, p.l[0]), lh = at(L, p.l[1]), re = at(R, p.r[0]), rh = at(R, p.r[1]);
  g.moveTo(L.x, L.y); g.lineTo(le.x, le.y); g.lineTo(lh.x, lh.y);
  g.moveTo(R.x, R.y); g.lineTo(re.x, re.y); g.lineTo(rh.x, rh.y);
  g.moveTo(hip.x, hip.y); g.lineTo(knees[0].x, knees[0].y); g.lineTo(feet[0].x, feet[0].y);
  g.moveTo(hip.x, hip.y); g.lineTo(knees[1].x, knees[1].y); g.lineTo(feet[1].x, feet[1].y);
  g.stroke();
  g.beginPath(); g.arc(x, L.y - t * 0.38, t * 0.24, 0, Math.PI * 2); g.stroke();
  g.restore();
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(" "); let line = "", yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > max && line) { g.fillText(line, x, yy); line = w; yy += lh; } else line = test;
  }
  if (line) g.fillText(line, x, yy);
}
export default game;
