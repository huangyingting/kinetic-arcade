"use client";
import type { Diff, GameMeta } from "@/games/catalog";
import { BONES } from "@/lib/vision/landmarks";
import type { VisionLoop } from "@/lib/vision/loop";
import { audio } from "./audio";
import { DemoBot } from "./bot";
import { Fx } from "./fx";
import { mulberry32 } from "./math";
import { Rig, toRaw, type RawPose } from "./rig";
import type { GameCtx, GameInstance, GameModule, Stage, Vec } from "./types";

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
      sfx: (n) => audio.play(n),
      say: (t) => audio.say(t),
    };
  }

  start() {
    this.last = performance.now();
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (!this.paused) this.frame(dt, now);
    };
    this.raf = requestAnimationFrame(tick);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    document.removeEventListener("visibilitychange", this.onVis);
    this.game.dispose?.();
  }

  private setPhase(p: Phase, info?: { missing?: string[] }) {
    this.phase = p; this.phaseAt = performance.now();
    this.o.onPhase(p, info);
    if (p === "countdown") audio.say(this.o.meta.steps[1] ?? "Get ready!");
  }

  private frame(dt: number, now: number) {
    const { stage, rig, o, ctx } = this;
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
      if (beat !== this.lastBeat && beat > 0) { this.lastBeat = beat; audio.play("tick"); }
      if (since >= COUNTDOWN) { audio.play("go"); this.setPhase("play"); }
    } else if (this.phase === "play") {
      ctx.dt = dt; ctx.clock += dt; ctx.heat = Math.min(1, ctx.clock / o.meta.duration);
      this.game.update(ctx);
      if (ctx.clock >= o.meta.duration) {
        audio.play("win");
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
      g.fillStyle = "rgba(15,23,42,.25)"; g.fillRect(0, 0, W, H);
    } else {
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, this.o.meta.id === "star-jacks" ? "#0b1030" : "#7dd3fc");
      grd.addColorStop(1, this.o.meta.id === "star-jacks" ? "#312e81" : "#bbf7d0");
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
    }
    if (this.rig.players.length > 1) {
      g.strokeStyle = "rgba(255,255,255,.5)"; g.setLineDash([12, 12]); g.lineWidth = 3;
      g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.setLineDash([]);
    }
  }

  /** Cartoon avatar over each tracked body (with a skeleton when enabled). */
  private drawPlayers() {
    const { g, obj } = this.stage;
    const avatar = this.o.module.backdrop === "scene" || this.o.demo;
    for (const p of this.rig.players) {
      const b = p.body;
      if (!b || !p.present) continue;
      if (avatar || this.o.showSkeleton) {
        g.lineCap = "round";
        g.strokeStyle = avatar ? p.color : "rgba(255,255,255,.7)";
        g.lineWidth = avatar ? Math.max(8, b.torso * 0.16) : 4 * obj;
        g.beginPath();
        for (const [a, c] of BONES) {
          if (b.vis[a] < 0.5 || b.vis[c] < 0.5) continue;
          g.moveTo(b.pts[a].x, b.pts[a].y); g.lineTo(b.pts[c].x, b.pts[c].y);
        }
        g.stroke();
      }
      if (avatar) {
        g.fillStyle = "#fde2c4"; g.strokeStyle = p.color; g.lineWidth = 5 * obj;
        circle(g, b.head.pos, b.head.r * 0.85, true, true);
        g.fillStyle = "#1f2937";
        const e = b.head.r * 0.28;
        circle(g, { x: b.head.pos.x - e, y: b.head.pos.y - e * 0.2 }, e * 0.28, true);
        circle(g, { x: b.head.pos.x + e, y: b.head.pos.y - e * 0.2 }, e * 0.28, true);
        g.beginPath(); g.arc(b.head.pos.x, b.head.pos.y + e * 0.5, e * 0.9, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      }
      for (const h of b.hands) {
        if (!h.ok) continue;
        g.fillStyle = p.color + "cc"; g.strokeStyle = "#fff"; g.lineWidth = 4 * obj;
        circle(g, h.pos, h.r * 0.55, true, true);
      }
    }
  }

  private drawHud(since: number) {
    const { g, W, H, ui } = this.stage, meta = this.o.meta;
    g.textAlign = "center"; g.textBaseline = "middle";
    if (this.phase === "play" || this.phase === "done") {
      const left = Math.max(0, Math.ceil(meta.duration - this.ctx.clock));
      pill(g, W / 2, 46 * ui, `⏱ ${left}s`, left <= 5 ? "#ef4444" : "#0f172a", 40 * ui);
      this.rig.players.forEach((p) => {
        const x = this.rig.players.length > 1 ? (p.zone.x0 + p.zone.x1) / 2 : 160 * ui; // top-left: DOM controls own the top-right
        pill(g, x, (this.rig.players.length > 1 ? 110 : 46) * ui, `${p.name}  ${Math.round(p.score)} ${meta.unit}`, p.color, 34 * ui);
      });
    }
    if (this.phase === "countdown") {
      const n = Math.ceil(COUNTDOWN - since);
      const k = 1 - (since % 1);
      g.font = `900 ${(160 + 80 * k) * ui}px ui-rounded, system-ui, sans-serif`;
      g.fillStyle = "#fff"; g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 12 * ui;
      g.strokeText(n > 0 ? String(n) : "GO!", W / 2, H / 2); g.fillText(n > 0 ? String(n) : "GO!", W / 2, H / 2);
    }
    if (this.phase === "ready") {
      for (const p of this.rig.players) {
        const cx = (p.zone.x0 + p.zone.x1) / 2;
        g.setLineDash([18, 14]); g.lineWidth = 6 * ui; g.strokeStyle = p.present ? "#22c55e" : "rgba(255,255,255,.85)";
        const w = (p.zone.x1 - p.zone.x0) * 0.5, h = H * 0.8;
        roundRect(g, cx - w / 2, H * 0.1, w, h, 40 * ui); g.stroke(); g.setLineDash([]);
        g.font = `800 ${38 * ui}px ui-rounded, system-ui, sans-serif`; g.fillStyle = "#fff";
        g.fillText(p.present ? "✓ Hold still…" : meta.framing === "full" ? "Step back: head to toe in view" : "Step in: show your upper body", cx, H * 0.5);
      }
    }
  }
}

function circle(g: CanvasRenderingContext2D, p: Vec, r: number, fill = false, stroke = false) {
  g.beginPath(); g.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2);
  if (fill) g.fill();
  if (stroke) g.stroke();
}
function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
}
function pill(g: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, size: number) {
  g.font = `800 ${size}px ui-rounded, system-ui, sans-serif`;
  const w = g.measureText(text).width + size * 1.2, h = size * 1.6;
  g.fillStyle = bg; g.globalAlpha = 0.85; roundRect(g, x - w / 2, y - h / 2, w, h, h / 2); g.fill(); g.globalAlpha = 1;
  g.fillStyle = "#fff"; g.fillText(text, x, y + size * 0.04);
}
