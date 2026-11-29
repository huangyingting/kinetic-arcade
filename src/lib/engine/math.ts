import type { Vec } from "./types";

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const len = (v: Vec) => Math.hypot(v.x, v.y);
export const mid = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
/** Frame-rate independent exponential smoothing factor. */
export const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);

/** Closest point on segment ab to p, with distance. Used for swipe hit-tests. */
export function segDist(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1) : 0;
  const q = { x: a.x + dx * t, y: a.y + dy * t };
  return { d: dist(p, q), t, q };
}

/** Small deterministic PRNG (mulberry32) so seeded levels replay identically. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Angle (radians) at joint b formed by a-b-c. */
export function angle(a: Vec, b: Vec, c: Vec) {
  const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y };
  return Math.acos(clamp((v1.x * v2.x + v1.y * v2.y) / ((len(v1) * len(v2)) || 1), -1, 1));
}
