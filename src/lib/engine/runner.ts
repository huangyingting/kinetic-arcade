"use client";
import type { Diff, GameMeta } from "@/games/catalog";
import { BONES } from "@/lib/vision/landmarks";
import type { VisionLoop } from "@/lib/vision/loop";
import { audio } from "./audio";
import { DemoBot } from "./bot";
import { NEON, cue, font, glow, studio } from "./draw";
import { Fx } from "./fx";
import { mulberry32 } from "./math";
import { Rig, toRaw, type RawPose } from "./rig";
import type { GameCtx, GameInstance, GameModule, Sfx, Stage, Vec } from "./types";

export type Phase = "ready" | "countdown" | "play" | "done";

export interface RoundResult {
  scores: number[];
  stats: Record<string, string | number>[];
  secs: number;
}

export interface RunnerOptions {
  canvas: HTMLCanvasElement;
  video: HTMLVideoElement | null;
  vision: VisionLoop | null;
  meta: GameMeta;
  module: GameModule;
  diff: Diff;
  players: number;
  demo: boolean;
  showSkeleton: boolean;
  seed: number;
  /** Silence all sound and voice (landing-page hero loop). */
  muted?: boolean;
  onPhase(p: Phase, info?: { missing?: string[] }): void;
  onFinish(r: RoundResult): void;
}

const COUNTDOWN = 3;

/** Owns the canvas, the per-frame loop, the rig and one game instance. */
export class GameRunner {
  private g: CanvasRenderingContext2D;
  private stage: Stage;
  private rig: Rig;
  private bots: DemoBot[] = [];
  private game!: GameInstance;
  private ctx!: GameCtx;
  private phase: Phase = "ready";
  private phaseAt = 0;
  private raf = 0;
  private last = 0;
  private seenSeq = -1;
  private stats: Record<string, string | number>[];
  private lastBeat = -1;
  private ro: ResizeObserver;
  private paused = false;
  private t = 0;

  constructor(private o: RunnerOptions) {
    this.g = o.canvas.getContext("2d")!;
    this.rig = new Rig(o.players);
    this.stats = Array.from({ length: o.players }, () => ({}));
    this.stage = { g: this.g, W: 1, H: 1, obj: 1, ui: 1, fx: new Fx() };
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(o.canvas);
    this.resize();
    this.buildCtx();
    this.game = o.module.create(this.ctx);
    this.setPhase(o.demo ? "countdown" : "ready");
    document.addEventListener("visibilitychange", this.onVis);
  }

  private onVis = () => { this.paused = document.hidden; this.last = performance.now(); };

  private resize() {
    const c = this.o.canvas, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth || 1280, H = c.clientHeight || 720;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(this.stage, { W, H, obj: H / 1080, ui: Math.min(W, H) / 1080 });
    const v = this.o.video;
    this.rig.map.fit(v?.videoWidth || 1280, v?.videoHeight || 720, W, H);
    this.rig.layout(W);
    if (this.o.demo) this.bots = this.rig.players.map((p) => new DemoBot((p.zone.x0 + p.zone.x1) / 2, H));
  }

  private buildCtx() {
    const fx = this.stage.fx, players = this.rig.players, stats = this.stats;
    const playing = () => this.phase === "play";
    this.ctx = {
      stage: this.stage,
      players: this.rig.players,
      diff: this.o.diff,
      dt: 0, clock: 0, heat: 0,
      rng: (s) => mulberry32(this.o.seed * 7919 + s),
      score: (i, pts, at, label) => {
        const p = players[i];
        if (!p || !playing()) return;
        p.score = Math.max(0, p.score + pts);
        if (at) fx.text(label ?? (pts > 0 ? `+${pts}` : `${pts}`), at.x, at.y, pts >= 0 ? "#fde047" : "#f87171", 44 * this.stage.ui);
      },
      stat: (i, label, value) => { if (stats[i]) stats[i][label] = value; },
      sfx: (n) => this.sfx(n),
      say: (t) => { if (!this.o.muted) audio.say(t); },
    };
  }

  private sfx(n: Sfx) { if (!this.o.muted) audio.play(n); }

  start() {
    this.last = performance.now();
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      // rAF timestamps can precede the performance.now() we seeded with, so clamp at 0 too.
      const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
      this.last = now;
      if (!this.paused && dt > 0) this.frame(dt, now);
      // Once the round is over, let effects settle, then stop drawing (the results card covers the stage).
      if (this.phase === "done" && now - this.phaseAt > 1200) cancelAnimationFrame(this.raf);
    };
    this.raf = requestAnimationFrame(tick);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    document.removeEventListener("visibilitychange", this.onVis);
    this.game.dispose?.();
    if (!this.o.muted && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }

  private setPhase(p: Phase, info?: { missing?: string[] }) {
    this.phase = p; this.phaseAt = performance.now();
    this.o.onPhase(p, info);
    if (p === "countdown" && !this.o.muted) audio.say(this.o.meta.steps[1] ?? "Get ready!");
  }

  private frame(dt: number, now: number) {
    const { stage, rig, o, ctx } = this;
    this.t += dt;
    // 1. Input: new detector frame, or demo bots.
    let poses: RawPose[] | undefined;
    if (o.demo) {
      poses = rig.players.map((p, i) => this.bots[i].step(this.phase === "play" && this.game.ai ? this.game.ai(i, ctx) : {}, dt, rig.map));
    } else if (o.vision && o.vision.frame.seq !== this.seenSeq) {
      this.seenSeq = o.vision.frame.seq;
      poses = o.vision.frame.poses.map(toRaw);
    }
    rig.update(poses, dt, now);

    // 2. Phase machine.
    const since = (now - this.phaseAt) / 1000;
    if (this.phase === "ready") {
      const missing = rig.players.filter((p) => !p.present).map((p) => p.name);
      if (!missing.length && since > 0.8) this.setPhase("countdown");
    } else if (this.phase === "countdown") {
      const beat = Math.ceil(COUNTDOWN - since);
      if (beat !== this.lastBeat && beat > 0) { this.lastBeat = beat; this.sfx("tick"); }
      if (since >= COUNTDOWN) { this.sfx("go"); this.setPhase("play"); }
    } else if (this.phase === "play") {
      ctx.dt = dt; ctx.clock += dt; ctx.heat = Math.min(1, ctx.clock / o.meta.duration);
      this.game.update(ctx);
      if (ctx.clock >= o.meta.duration) {
        this.sfx("win");
        this.setPhase("done");
        o.onFinish({ scores: rig.players.map((p) => Math.round(p.score)), stats: this.stats, secs: Math.round(ctx.clock) });
      }
    }
    stage.fx.update(dt, 900 * stage.obj);

    // 3. Draw.
    this.drawBackdrop();
    if (this.phase === "play" || this.phase === "done") this.game.draw(ctx);
    this.drawPlayers();
    stage.fx.draw(stage.g);
    this.drawHud(since);
  }

  private drawBackdrop() {
    const { g, W, H } = this.stage, v = this.o.video;
    if (this.o.module.backdrop === "camera" && v && v.readyState >= 2 && !this.o.demo) {
      const m = this.rig.map;
      g.save();
      g.translate(W, 0); g.scale(-1, 1);
      g.drawImage(v, W - m.ox - v.videoWidth * m.s, m.oy, v.videoWidth * m.s, v.videoHeight * m.s);
      g.restore();
      const shade = g.createLinearGradient(0, 0, 0, H);
      shade.addColorStop(0, "rgba(5,6,13,.55)"); shade.addColorStop(0.25, "rgba(5,6,13,.25)"); shade.addColorStop(1, "rgba(5,6,13,.45)");
      g.fillStyle = shade; g.fillRect(0, 0, W, H);
    } else {
      studio(g, W, H, this.o.meta.accent[0] + "40", this.phase === "play" ? this.t : 0);
    }
    const players = this.rig.players;
    if (players.length > 1) {
      g.save(); g.strokeStyle = "rgba(255,255,255,.35)"; g.setLineDash([10, 14]); g.lineWidth = 2;
      g.beginPath();
      for (const p of players.slice(1)) { g.moveTo(p.zone.x0, 0); g.lineTo(p.zone.x0, H); }
      g.stroke(); g.restore();
    }
  }

  /** Neon skeleton over each tracked body: a full avatar in scene/demo mode, a light overlay on camera. */
  private drawPlayers() {
    const { g, obj } = this.stage;
    const avatar = this.o.module.backdrop === "scene" || this.o.demo;
    for (const p of this.rig.players) {
      const b = p.body;
      if (!b || !p.present || !(avatar || this.o.showSkeleton)) continue;
      g.save();
      g.lineCap = "round"; g.lineJoin = "round";
      const w = avatar ? Math.max(4, b.torso * 0.065) : Math.max(3, 4 * obj);
      // Soft body fill for the avatar.
      if (avatar) {
        g.strokeStyle = p.color + "18"; g.lineWidth = w * 2.4;
        g.beginPath();
        for (const [a, c] of BONES) { if (b.vis[a] < 0.5 || b.vis[c] < 0.5) continue; g.moveTo(b.pts[a].x, b.pts[a].y); g.lineTo(b.pts[c].x, b.pts[c].y); }
        g.stroke();
      }
      glow(g, p.color, avatar ? 16 * obj : 10 * obj);
      g.strokeStyle = avatar ? p.color : p.color + "cc"; g.lineWidth = w;
      g.beginPath();
      for (const [a, c] of BONES) { if (b.vis[a] < 0.5 || b.vis[c] < 0.5) continue; g.moveTo(b.pts[a].x, b.pts[a].y); g.lineTo(b.pts[c].x, b.pts[c].y); }
      g.stroke();
      g.fillStyle = "#fff";
      for (const l of [...b.elbows, ...b.knees]) if (l.ok) { g.beginPath(); g.arc(l.pos.x, l.pos.y, w * 0.55, 0, Math.PI * 2); g.fill(); }
      if (avatar) {
        g.lineWidth = w * 0.8; g.strokeStyle = p.color;
        circle(g, b.head.pos, b.head.r * 0.72, false, true);
        g.fillStyle = p.color + "33"; circle(g, b.head.pos, b.head.r * 0.72, true);
      }
      for (const h of b.hands) {
        if (!h.ok) continue;
        g.fillStyle = p.color; g.strokeStyle = "#fff"; g.lineWidth = 3 * obj;
        circle(g, h.pos, h.r * (avatar ? 0.42 : 0.32), true, true);
      }
      g.restore();
    }
  }

  private drawHud(since: number) {
    const { g, W, H, ui } = this.stage, meta = this.o.meta, n = this.rig.players.length;
    if (this.phase === "play" || this.phase === "done") {
      const left = Math.max(0, meta.duration - this.ctx.clock);
      // Round progress: a thin bar on the top edge plus a seconds readout.
      g.save(); g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(0, 0, W, 6 * ui);
      glow(g, meta.accent[0], 12 * ui); g.fillStyle = left <= 5 ? NEON.red : meta.accent[0]; g.fillRect(0, 0, W * (1 - left / meta.duration), 6 * ui); g.restore();
      glass(g, W / 2 - 70 * ui, 22 * ui, 140 * ui, 56 * ui);
      cue(g, `${Math.ceil(left)}s`, W / 2, 50 * ui, 34 * ui, left <= 5 ? NEON.red : NEON.white);
      // 3–4 lanes put the middle score cards under the centre of the screen, where games draw
      // their own strip (HIIT stations): use compact cards below it.
      const k = n > 2 ? 0.75 : 1, bw = 220 * ui * k, bh = 78 * ui * k;
      this.rig.players.forEach((p) => {
        const label = n > 1 ? p.name : "SCORE";
        const x = n > 1 ? (p.zone.x0 + p.zone.x1) / 2 - bw / 2 : 24 * ui, y = n > 2 ? 136 * ui : n > 1 ? 92 * ui : 22 * ui;
        glass(g, x, y, bw, bh);
        g.save(); g.textAlign = "left"; g.textBaseline = "alphabetic";
        g.font = font(700, 15 * ui * k); g.fillStyle = p.color; g.fillText(label, x + 18 * ui * k, y + 26 * ui * k);
        const sc = String(Math.round(p.score));
        g.font = font(800, 40 * ui * k); g.fillStyle = NEON.white; g.fillText(sc, x + 18 * ui * k, y + 64 * ui * k);
        const sw = g.measureText(sc).width;
        g.font = font(600, 16 * ui * k); g.fillStyle = "rgba(255,255,255,.5)"; g.fillText(meta.unit, x + 26 * ui * k + sw, y + 64 * ui * k);
        g.restore();
      });
    }
    if (this.phase === "countdown") {
      const n = Math.ceil(COUNTDOWN - since), k = 1 - (since % 1);
      g.save(); g.fillStyle = `rgba(5,6,13,${0.35 * k})`; g.fillRect(0, 0, W, H); g.restore();
      cue(g, n > 0 ? String(n) : "GO", W / 2, H / 2, (170 + 90 * k) * ui, n > 0 ? NEON.white : NEON.lime);
      cue(g, meta.name.toUpperCase(), W / 2, H / 2 + 170 * ui, 30 * ui, meta.accent[0]);
    }
    if (this.phase === "ready") {
      for (const p of this.rig.players) {
        const cx = (p.zone.x0 + p.zone.x1) / 2, ok = p.present;
        const w = (p.zone.x1 - p.zone.x0) * (n > 1 ? 0.6 : 0.36), h = H * 0.82, x = cx - w / 2, y = H * 0.09;
        g.save(); g.strokeStyle = ok ? NEON.lime : "rgba(255,255,255,.7)"; g.lineWidth = 5 * ui; glow(g, ok ? NEON.lime : "transparent", 20 * ui);
        // Corner brackets rather than a full box.
        const c = 48 * ui;
        for (const [px, py, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
          g.beginPath(); g.moveTo(px, py + dy * c); g.lineTo(px, py); g.lineTo(px + dx * c, py); g.stroke();
        }
        g.restore();
        const msg = ok ? (n > 2 ? "LOCKED ON" : "LOCKED ON · hold still") : n > 2 ? `${p.name} · step in` : meta.framing === "full" ? "Step back · head to toe in frame" : "Step in · waist up in frame";
        cue(g, msg, cx, H * 0.5, (n > 2 ? 28 : 34) * ui, ok ? NEON.lime : NEON.white);
      }
    }
  }
}

function glass(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.save(); g.fillStyle = "rgba(6,8,18,.62)"; g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 1.5;
  g.beginPath(); g.roundRect(x, y, w, h, Math.min(18, h / 3)); g.fill(); g.stroke(); g.restore();
}

function circle(g: CanvasRenderingContext2D, p: Vec, r: number, fill = false, stroke = false) {
  g.beginPath(); g.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2);
  if (fill) g.fill();
  if (stroke) g.stroke();
}
