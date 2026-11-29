"use client";
import type { Diff } from "./catalog";
import { NEON, bar, cue, font } from "@/lib/engine/draw";
import { HighKnees, Latch } from "@/lib/engine/moves";
import type { AiIntent, GameModule, PlayerView } from "@/lib/engine/types";

const WORK = 18, REST = 5, SLOT = WORK + REST;
type Id = "jacks" | "squats" | "knees" | "press";
const STATIONS: { id: Id; name: string; tip: string; w: number }[] = [
  { id: "jacks", name: "Jumping Jacks", tip: "Arms all the way up, feet wide", w: 2 },
  { id: "squats", name: "Squats", tip: "Sit back, chest up, full stand at the top", w: 2 },
  { id: "knees", name: "High Knees", tip: "Drive each knee to hip height", w: 1 },
  { id: "press", name: "Overhead Press", tip: "Hands from shoulders to straight overhead", w: 2 },
];
const SQUAT: Record<Diff, number> = { easy: 0.28, medium: 0.35, hard: 0.45 };

const game: GameModule = {
  backdrop: "camera",
  create(ctx0) {
    const pl = ctx0.players.map(() => ({
      squat: new Latch(SQUAT[ctx0.diff], 0.12), press: new Latch(0.15, -0.35), knees: new HighKnees(),
      reps: [0, 0, 0, 0], pop: 0,
    }));
    let slot = -1, working = false;

    const count = (p: PlayerView, i: number, id: Id): boolean => {
      const s = pl[i], b = p.body!;
      // Keep every detector's latch state current, but only the active station counts.
      const sq = s.squat.step(p.lift);
      const pr = s.press.step(Math.min(b.head.pos.y - b.hands[0].pos.y, b.head.pos.y - b.hands[1].pos.y) / b.torso);
      const kn = s.knees.step(b) !== null;
      return id === "jacks" ? p.events.has("jack") : id === "squats" ? sq : id === "knees" ? kn : pr;
    };

    return {
      update(ctx) {
        const n = Math.min(STATIONS.length - 1, Math.floor(ctx.clock / SLOT)), w = ctx.clock - n * SLOT < WORK;
        if (n !== slot || w !== working) {
          slot = n; working = w;
          if (w) { ctx.sfx("go"); ctx.say(STATIONS[n].name); }
          else if (n + 1 < STATIONS.length) { ctx.sfx("chime"); ctx.say(`Rest. Next, ${STATIONS[n + 1].name}`); }
        }
        const st = STATIONS[n];
        ctx.players.forEach((p, i) => {
          const s = pl[i];
          s.pop = Math.max(0, s.pop - ctx.dt * 4);
          if (!p.body || !p.present) return;
          if (count(p, i, st.id) && working) {
            s.reps[n]++; s.pop = 1;
            ctx.score(i, st.w, { x: p.body.shoulderC.x, y: p.body.head.pos.y - p.body.torso * 0.7 }, `+${st.w}`);
            ctx.sfx("rep");
          }
          const total = s.reps.reduce((a, b) => a + b, 0);
          const bestK = s.reps.indexOf(Math.max(...s.reps));
          const workSecs = Math.min(ctx.clock, n * WORK + Math.min(WORK, ctx.clock - n * SLOT));
          ctx.stat(i, "Total reps", total);
          ctx.stat(i, "Best station", total ? `${STATIONS[bestK].name} · ${s.reps[bestK]}` : "–");
          ctx.stat(i, "Reps / min", workSecs > 5 ? Math.round((total / workSecs) * 60) : "–");
          STATIONS.forEach((x, k) => ctx.stat(i, x.name, s.reps[k]));
        });
      },

      draw(ctx) {
        const { g, W, H, ui } = ctx.stage;
        const n = Math.max(0, slot), st = STATIONS[n], inSlot = ctx.clock - n * SLOT;
        if (!working) {
          g.fillStyle = "rgba(5,6,13,.72)"; g.fillRect(0, 0, W, H);
          const next = STATIONS[n + 1];
          if (next) {
            const left = Math.max(0, Math.ceil(SLOT - inSlot));
            cue(g, "REST", W / 2, H * 0.3, 90 * ui, NEON.cyan);
            cue(g, String(left), W / 2, H * 0.48, 150 * ui, NEON.white);
            cue(g, `Next: ${next.name}`, W / 2, H * 0.66, 52 * ui, NEON.lime);
            g.font = font(500, 26 * ui); g.fillStyle = "rgba(255,255,255,.75)"; g.textAlign = "center"; g.fillText(next.tip, W / 2, H * 0.73);
          }
          return;
        }
        // Station rail across the top-centre.
        const rw = 520 * ui, rx = W / 2 - rw / 2, ry = 96 * ui;
        STATIONS.forEach((x, k) => {
          const seg = rw / STATIONS.length, cx = rx + seg * k + seg / 2;
          g.save(); g.font = font(700, 16 * ui); g.textAlign = "center"; g.fillStyle = k === n ? NEON.lime : k < n ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.3)";
          g.fillText(x.name.toUpperCase(), cx, ry); g.restore();
        });
        bar(g, rx, ry + 14 * ui, rw, 6 * ui, (n + inSlot / WORK) / STATIONS.length, NEON.lime);

        ctx.players.forEach((p, i) => {
          const s = pl[i], zc = (p.zone.x0 + p.zone.x1) / 2;
          const scale = 1 + s.pop * 0.25;
          cue(g, String(s.reps[n]), zc, H - 150 * ui, 130 * ui * scale, s.pop > 0 ? NEON.lime : NEON.white);
          cue(g, st.name.toUpperCase(), zc, H - 62 * ui, 34 * ui, NEON.lime);
        });
        const left = Math.max(0, WORK - inSlot);
        if (left < 4) cue(g, left < 1 ? "TIME!" : `${Math.ceil(left)}`, W / 2, H * 0.4, 120 * ui, NEON.amber);
        if (inSlot < 2) {
          g.font = font(500, 24 * ui); g.fillStyle = "rgba(255,255,255,.8)"; g.textAlign = "center"; g.fillText(st.tip, W / 2, H * 0.2);
        }
      },

      ai(i, ctx) {
        const b = ctx.players[i].body;
        if (!b || !working) return {};
        const t = ctx.clock;
        const it: AiIntent = {};
        switch (STATIONS[slot].id) {
          case "jacks": it.jack = true; break;
          case "squats": it.squat = (t * 0.75) % 1 < 0.5; break;
          case "knees": it.knee = (Math.floor(t * 2.6) % 2) as 0 | 1; break;
          case "press": {
            const upPh = (t * 0.9) % 1 < 0.5, sh = b.shoulderC, T = b.torso;
            it.hands = upPh
              ? [{ x: sh.x - T * 0.3, y: b.head.pos.y - T * 0.75 }, { x: sh.x + T * 0.3, y: b.head.pos.y - T * 0.75 }]
              : [{ x: sh.x - T * 0.5, y: sh.y - T * 0.05 }, { x: sh.x + T * 0.5, y: sh.y - T * 0.05 }];
          }
        }
        return it;
      },
    };
  },
};
export default game;
