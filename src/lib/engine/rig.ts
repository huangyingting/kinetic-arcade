import { J, LANDMARK_COUNT } from "@/lib/vision/landmarks";
import { clamp, dist, ease, mid } from "./math";
import type { Body, BodyEvent, Limb, PlayerView, Vec } from "./types";

/** A landmark set as delivered by the detector (or the demo bot), normalised 0..1. */
export interface RawPose { x: number[]; y: number[]; vis: number[] }

/** Maps normalised camera coords to canvas px: cover-fit + horizontal mirror. */
export class Mapper {
  s = 1; ox = 0; oy = 0; vw = 1; vh = 1; W = 1; H = 1;
  constructor(public mirror = true) {}
  fit(vw: number, vh: number, W: number, H: number) {
    this.vw = vw; this.vh = vh; this.W = W; this.H = H;
    this.s = Math.max(W / vw, H / vh);
    this.ox = (W - vw * this.s) / 2; this.oy = (H - vh * this.s) / 2;
  }
  toScreen(nx: number, ny: number): Vec {
    const x = (this.mirror ? 1 - nx : nx) * this.vw * this.s + this.ox;
    return { x, y: ny * this.vh * this.s + this.oy };
  }
  fromScreen(x: number, y: number): Vec {
    const nx = (x - this.ox) / (this.vw * this.s);
    return { x: this.mirror ? 1 - nx : nx, y: (y - this.oy) / (this.vh * this.s) };
  }
}

const COLORS = ["#c6ff3d", "#3df5ff", "#ff3d9a", "#ffb23d"];

interface Track { id: number; pose: RawPose; cx: number; lastSeen: number; torso: number }

/** Keeps identities stable across frames: MediaPipe returns poses in arbitrary order. */
class Tracker {
  tracks: Track[] = [];
  private next = 1;
  update(poses: RawPose[], now: number) {
    const used = new Set<Track>();
    for (const pose of poses) {
      const cx = (pose.x[J.leftShoulder] + pose.x[J.rightShoulder]) / 2;
      const torso = Math.hypot(
        cx - (pose.x[J.leftHip] + pose.x[J.rightHip]) / 2,
        (pose.y[J.leftShoulder] + pose.y[J.rightShoulder] - pose.y[J.leftHip] - pose.y[J.rightHip]) / 2,
      );
      let best: Track | null = null, bd = 0.25;
      for (const t of this.tracks) {
        if (used.has(t)) continue;
        const d = Math.abs(t.cx - cx);
        if (d < bd) { bd = d; best = t; }
      }
      if (best) Object.assign(best, { pose, cx, lastSeen: now, torso });
      else { best = { id: this.next++, pose, cx, lastSeen: now, torso }; this.tracks.push(best); }
      used.add(best);
    }
    this.tracks = this.tracks.filter((t) => now - t.lastSeen < 600);
    return used;
  }
}

export class Player implements PlayerView {
  present = false;
  body: Body | null = null;
  zone = { x0: 0, x1: 1 };
  motion = { energy: 0 };
  events = new Set<BodyEvent>();
  lift = 0;
  score = 0;
  color: string;
  trackId = -1;

  private sm = Array.from({ length: LANDMARK_COUNT }, () => ({ x: 0, y: 0 }));
  private vel = Array.from({ length: LANDMARK_COUNT }, () => ({ x: 0, y: 0 }));
  private fresh = true;
  private homeY = NaN;
  private heldSince = 0;
  private armed = { jump: true, squat: true, handsUp: true };
  private jackOpen = false;

  constructor(public index: number, public name: string) { this.color = COLORS[index % COLORS.length]; }

  reset() {
    this.trackId = -1; this.present = false; this.body = null; this.fresh = true;
    this.homeY = NaN; this.jackOpen = false; this.lift = 0;
  }

  follow(raw: RawPose, map: Mapper, dt: number, now: number) {
    dt = Math.max(dt, 1e-3); // velocities divide by dt
    const a = this.fresh ? 1 : ease(dt, 30), o = ease(dt, 18);
    for (let i = 0; i < LANDMARK_COUNT; i++) {
      const p = map.toScreen(raw.x[i], raw.y[i]), s = this.sm[i], px = s.x, py = s.y;
      s.x += (p.x - s.x) * a; s.y += (p.y - s.y) * a;
      const v = this.vel[i];
      if (this.fresh) { v.x = 0; v.y = 0; }
      else { v.x += ((s.x - px) / dt - v.x) * o; v.y += ((s.y - py) / dt - v.y) * o; }
    }
    this.fresh = false;
    this.body = this.buildBody(raw.vis, map);
    this.measure(this.body, dt, now);
  }

  private buildBody(vis: number[], map: Mapper): Body {
    const n = this.sm, V = this.vel, unit = map.H / 1080;
    const m = (a: number, b: number) => mid(n[a], n[b]);
    const mv = (a: number, b: number) => mid(V[a], V[b]);
    const torso = Math.max(20, dist(m(J.leftShoulder, J.rightShoulder), m(J.leftHip, J.rightHip)));
    // Palm centre: extend wrist→(index,pinky midpoint) by 40%, as the original does.
    const hand = (w: number, i: number, p: number): Limb => {
      const k = m(i, p), wr = n[w];
      return { pos: { x: k.x + (k.x - wr.x) * 0.4, y: k.y + (k.y - wr.y) * 0.4 }, vel: mv(i, p),
        r: Math.max(26 * unit, torso * 0.27), ok: vis[w] > 0.5 };
    };
    const joint = (j: number, r: number): Limb => ({ pos: { ...n[j] }, vel: { ...V[j] }, r, ok: vis[j] > 0.5 });
    const foot = (a: number, f: number): Limb => ({
      pos: { x: n[a].x * 0.4 + n[f].x * 0.6, y: n[a].y * 0.4 + n[f].y * 0.6 }, vel: { ...V[f] },
      r: Math.max(24 * unit, torso * 0.22), ok: Math.min(vis[a], vis[f]) > 0.5,
    });
    const sortX = <T extends Limb>(p: [T, T]): [T, T] => (p[0].pos.x > p[1].pos.x ? [p[1], p[0]] : p);
    const ears = m(J.leftEar, J.rightEar), nose = n[J.nose];
    const le = n[J.leftEye], re = n[J.rightEye];
    let roll = Math.atan2(re.y - le.y, re.x - le.x);
    if (roll > Math.PI / 2) roll -= Math.PI;
    if (roll < -Math.PI / 2) roll += Math.PI;
    return {
      pts: n.map((p) => ({ ...p })),
      vis: [...vis],
      head: {
        pos: { x: (nose.x + ears.x) / 2, y: (nose.y + ears.y) / 2 - torso * 0.08 }, vel: { ...V[J.nose] },
        r: Math.max(30 * unit, torso * 0.36, dist(n[J.leftEar], n[J.rightEar]) * 0.75), ok: vis[J.nose] > 0.5,
      },
      hands: sortX([hand(J.leftWrist, J.leftIndex, J.leftPinky), hand(J.rightWrist, J.rightIndex, J.rightPinky)]),
      feet: sortX([foot(J.leftAnkle, J.leftFoot), foot(J.rightAnkle, J.rightFoot)]),
      knees: sortX([joint(J.leftKnee, Math.max(22 * unit, torso * 0.18)), joint(J.rightKnee, Math.max(22 * unit, torso * 0.18))]),
      elbows: sortX([joint(J.leftElbow, Math.max(18 * unit, torso * 0.14)), joint(J.rightElbow, Math.max(18 * unit, torso * 0.14))]),
      shoulderC: m(J.leftShoulder, J.rightShoulder),
      hipC: m(J.leftHip, J.rightHip),
      torso,
      roll: clamp(roll, -0.6, 0.6),
    };
  }

  /** Turns continuous motion into discrete events (jump / squat / hands-up / jumping jack). */
  private measure(b: Body, dt: number, now: number) {
    let sum = 0, cnt = 0;
    for (const i of [J.leftWrist, J.rightWrist, J.leftElbow, J.rightElbow, J.leftKnee, J.rightKnee, J.nose]) {
      if (b.vis[i] > 0.5) { sum += Math.hypot(this.vel[i].x, this.vel[i].y) / b.torso; cnt++; }
    }
    this.motion.energy += ((cnt ? sum / cnt : 0) - this.motion.energy) * ease(dt, 5);

    // Vertical posture relative to a slowly adapting "standing" baseline of the shoulders.
    const y = b.shoulderC.y;
    if (Number.isNaN(this.homeY)) this.homeY = y;
    this.lift = (y - this.homeY) / b.torso;
    const active = Math.abs(this.lift) > 0.12;
    if (!active) this.heldSince = now;
    if (!active || now - this.heldSince > 2500) this.homeY += (y - this.homeY) * ease(dt, active ? 0.6 : 1.5);

    const fire = (e: BodyEvent) => this.events.add(e);
    if (this.armed.jump && this.lift < -0.22 && this.vel[J.nose].y < 0) { fire("jump"); this.armed.jump = false; }
    if (this.lift > -0.08) this.armed.jump = true;
    if (this.armed.squat && this.lift > 0.35) { fire("squat"); this.armed.squat = false; }
    if (this.lift < 0.15) this.armed.squat = true;

    const [h0, h1] = b.hands;
    const up = h0.ok && h1.ok && h0.pos.y < b.head.pos.y && h1.pos.y < b.head.pos.y;
    if (up && this.armed.handsUp) { fire("handsUp"); this.armed.handsUp = false; }
    if (!up) this.armed.handsUp = true;

    const shoulderW = dist(b.pts[J.leftShoulder], b.pts[J.rightShoulder]);
    const feetSeen = b.feet[0].ok && b.feet[1].ok;
    const feetApart = !feetSeen || Math.abs(b.feet[0].pos.x - b.feet[1].pos.x) > shoulderW * 1.25;
    const armsHigh = h0.ok && h1.ok && h0.pos.y < b.shoulderC.y - b.torso * 0.35 && h1.pos.y < b.shoulderC.y - b.torso * 0.35;
    const armsLow = h0.pos.y > b.shoulderC.y + b.torso * 0.1 && h1.pos.y > b.shoulderC.y + b.torso * 0.1;
    if (!this.jackOpen && armsHigh && feetApart) { this.jackOpen = true; fire("jack"); }
    else if (this.jackOpen && armsLow) this.jackOpen = false;
  }
}

/** Owns players, assigns detector tracks to them by screen zone. */
export class Rig {
  players: Player[];
  map = new Mapper(true);
  private tracker = new Tracker();

  constructor(count: number) {
    this.players = Array.from({ length: count }, (_, i) => new Player(i, count > 1 ? `P${i + 1}` : "You"));
  }

  layout(W: number) {
    const n = this.players.length;
    this.players.forEach((p, i) => (p.zone = { x0: (W * i) / n, x1: (W * (i + 1)) / n }));
  }

  /** Called once per tick. `poses` is undefined when no new detector frame arrived. */
  update(poses: RawPose[] | undefined, dt: number, now: number) {
    for (const p of this.players) p.events.clear();
    if (poses) this.tracker.update(poses, now);
    const tracks = this.tracker.tracks;
    const live = new Set(tracks.map((t) => t.id));
    for (const p of this.players) if (p.trackId >= 0 && !live.has(p.trackId)) p.reset();

    const taken = new Set(this.players.map((p) => p.trackId));
    const free = tracks.filter((t) => !taken.has(t.id));
    for (const p of this.players) {
      if (p.trackId >= 0 || !free.length) continue;
      const zc = (p.zone.x0 + p.zone.x1) / 2, zw = p.zone.x1 - p.zone.x0;
      let best: Track | null = null, bs = -Infinity;
      for (const t of free) {
        const sx = this.map.toScreen(t.cx, 0).x;
        if (this.players.length > 1 && (sx < p.zone.x0 || sx >= p.zone.x1)) continue;
        const s = t.torso * 4 - (Math.abs(sx - zc) / zw) * 1.2; // prefer big (near) + centred
        if (s > bs) { bs = s; best = t; }
      }
      if (best) { p.reset(); p.trackId = best.id; free.splice(free.indexOf(best), 1); }
    }
    for (const p of this.players) {
      const t = tracks.find((t) => t.id === p.trackId);
      if (t && now - t.lastSeen < 300) { p.follow(t.pose, this.map, dt, now); p.present = true; }
      else p.present = false;
    }
  }
}

export function toRaw(lm: { x: number; y: number; visibility?: number }[]): RawPose {
  return { x: lm.map((p) => p.x), y: lm.map((p) => p.y), vis: lm.map((p) => p.visibility ?? 1) };
}
