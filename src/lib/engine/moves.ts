// Small, reusable movement detectors built on the rig's smoothed body.
import { dist, len } from "./math";
import type { Body } from "./types";

/** Two-threshold latch: fires once when `v` crosses `on`, re-arms after it falls back past `off`. */
export class Latch {
  private armed = true;
  constructor(private on: number, private off: number) {}
  /** Returns true on the tick the value crosses `on` (direction inferred from on > off). */
  step(v: number) {
    const up = this.on > this.off;
    if (this.armed && (up ? v >= this.on : v <= this.on)) { this.armed = false; return true; }
    if (!this.armed && (up ? v <= this.off : v >= this.off)) this.armed = true;
    return false;
  }
  get isArmed() { return this.armed; }
  reset() { this.armed = true; }
}

/** Knee height above the hip line in torso units (≈ −0.75 standing, ≈ 0 thigh horizontal). */
export function kneeRise(b: Body, side: 0 | 1) {
  return -(b.knees[side].pos.y - b.hipC.y) / b.torso;
}

/** High-knee counter: alternating knees rising to near hip height. */
export class HighKnees {
  private latches = [new Latch(-0.38, -0.6), new Latch(-0.38, -0.6)];
  private lastSide = -1;
  count = 0;
  step(b: Body): 0 | 1 | null {
    for (const side of [0, 1] as const) {
      if (!b.knees[side].ok) continue;
      if (this.latches[side].step(kneeRise(b, side))) {
        if (side !== this.lastSide) { this.count++; this.lastSide = side; return side; }
      }
    }
    return null;
  }
}

/** Palm speed in torso lengths per second (≈ ×0.5 for m/s on an adult). */
export const handSpeed = (b: Body, k: 0 | 1) => len(b.hands[k].vel) / b.torso;

/** How far the palm is from its shoulder in torso units (≈ 1.1 at full reach). */
export function reach(b: Body, k: 0 | 1) {
  const s = b.pts[11].x < b.pts[12].x ? [b.pts[11], b.pts[12]] : [b.pts[12], b.pts[11]];
  return dist(b.hands[k].pos, s[k]) / b.torso;
}

/** Torso-units → metres, assuming an average adult torso of ~0.5 m. */
export const TORSO_M = 0.5;
