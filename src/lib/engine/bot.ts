import { J, LANDMARK_COUNT } from "@/lib/vision/landmarks";
import { clamp, ease } from "./math";
import type { Mapper, RawPose } from "./rig";
import type { AiIntent, Vec } from "./types";

/**
 * Procedural stand-in player for demo mode (no camera). It builds a stick
 * figure in screen space from the game's AiIntent and converts it back to
 * normalised landmarks, so it exercises the exact same rig as a real player.
 */
export class DemoBot {
  private hands: [Vec, Vec];
  private liftY = 0; // + down (squat), − up (jump)
  private jumpT = -1;
  private jackPhase = 0;
  private jackOn = false;
  private sway = Math.random() * 10;
  private shiftX = 0;
  private spread = 0;
  private knee: [number, number] = [0, 0];
  private tree = 0;

  constructor(private cx: number, private H: number) {
    const h = H * 0.78;
    this.hands = [{ x: cx - h * 0.14, y: H * 0.5 }, { x: cx + h * 0.14, y: H * 0.5 }];
  }

  step(intent: AiIntent, dt: number, map: Mapper): RawPose {
    const H = this.H, h = H * 0.78, top = H * 0.12;
    this.sway += dt;
    const torso = h * 0.3;
    this.shiftX += ((intent.shift ?? 0) * torso - this.shiftX) * ease(dt, 7);
    const cx = this.cx + this.shiftX + Math.sin(this.sway * 0.7) * h * 0.02;

    // Vertical: jump is a 0.5 s ballistic arc; squat is held while requested.
    if (intent.jump && this.jumpT < 0) this.jumpT = 0;
    let lift = intent.depth !== undefined ? h * 0.3 * clamp(intent.depth, 0, 1) : intent.squat ? h * 0.24 : 0;
    if (this.jumpT >= 0) {
      this.jumpT += dt;
      const k = this.jumpT / 0.5;
      lift = -Math.sin(Math.PI * clamp(k, 0, 1)) * h * 0.16;
      if (k >= 1) this.jumpT = -1;
    }
    this.liftY += (lift - this.liftY) * ease(dt, intent.depth !== undefined ? 30 : 14);

    if (intent.jack) { this.jackPhase += dt * 2.6; this.jackOn = Math.sin(this.jackPhase * Math.PI) > 0; }
    else this.jackOn = false;

    const y = (f: number) => top + f * h + this.liftY * (f < 0.6 ? 1 : 0.35);
    const sh = { l: { x: cx - h * 0.1, y: y(0.2) }, r: { x: cx + h * 0.1, y: y(0.2) } };
    const hip = { l: { x: cx - h * 0.06, y: y(0.5) }, r: { x: cx + h * 0.06, y: y(0.5) } };
    const wantSpread = this.jackOn ? h * 0.16 : intent.feet === "wide" ? h * 0.2 : h * 0.06;
    this.spread += (wantSpread - this.spread) * ease(dt, this.jackOn ? 30 : 9);
    const spread = this.spread;
    this.tree += ((intent.feet === "tree" ? 1 : 0) - this.tree) * ease(dt, 6);
    for (let i = 0; i < 2; i++) this.knee[i] += ((intent.knee === i ? 1 : 0) - this.knee[i]) * ease(dt, 16);
    const bend = Math.max(0, this.liftY) * 0.8;
    const groundY = top + 0.93 * h + Math.min(0, this.liftY);
    const legs = [-1, 1].map((side, i) => {
      let k = { x: cx + side * (spread * 0.8 + bend * 0.5), y: y(0.72) };
      let a = { x: cx + side * spread, y: groundY };
      const up = Math.max(this.knee[i], i === 1 ? this.tree : 0);
      if (up > 0.01) {
        // High knee / tree: thigh swings up toward hip height, the foot tucks under.
        const kt = i === 1 && this.tree > this.knee[i]
          ? { x: cx + side * h * 0.13, y: y(0.62) } // knee out to the side, foot on the standing knee
          : { x: cx + side * h * 0.07, y: y(0.53) };
        const at = i === 1 && this.tree > this.knee[i] ? { x: cx - h * 0.005, y: y(0.7) } : { x: cx + side * h * 0.08, y: y(0.78) };
        k = { x: k.x + (kt.x - k.x) * up, y: k.y + (kt.y - k.y) * up };
        a = { x: a.x + (at.x - a.x) * up, y: a.y + (at.y - a.y) * up };
      }
      return { k, a };
    });
    const knee = { l: legs[0].k, r: legs[1].k };
    const ankle = { l: legs[0].a, r: legs[1].a };

    // Hand targets.
    const rest: [Vec, Vec] = this.jackOn
      ? [{ x: cx - h * 0.2, y: y(-0.02) }, { x: cx + h * 0.2, y: y(-0.02) }]
      : [{ x: cx - h * 0.13, y: y(0.48) }, { x: cx + h * 0.13, y: y(0.48) }];
    const want: [Vec, Vec] = [rest[0], rest[1]];
    if (intent.hands) intent.hands.forEach((t, i) => t && (want[i] = t));
    else if (intent.hand) want[intent.hand.x < cx ? 0 : 1] = intent.hand;
    const reach = h * 0.33;
    const shoulders = [sh.l, sh.r];
    for (let i = 0; i < 2; i++) {
      const s = shoulders[i], t = want[i];
      const dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, reach / d);
      const tgt = { x: s.x + dx * k, y: s.y + dy * k };
      const r = ease(dt, intent.hand || intent.hands ? 11 : 8);
      this.hands[i].x += (tgt.x - this.hands[i].x) * r;
      this.hands[i].y += (tgt.y - this.hands[i].y) * r;
    }

    const pts: Vec[] = Array.from({ length: LANDMARK_COUNT }, () => ({ x: cx, y: y(0.1) }));
    const set = (i: number, p: Vec) => (pts[i] = p);
    const headY = y(0.07);
    set(J.nose, { x: cx, y: headY + h * 0.01 });
    [J.leftEyeInner, J.leftEye, J.leftEyeOuter].forEach((j, k) => set(j, { x: cx - h * (0.012 + k * 0.008), y: headY - h * 0.012 }));
    [J.rightEyeInner, J.rightEye, J.rightEyeOuter].forEach((j, k) => set(j, { x: cx + h * (0.012 + k * 0.008), y: headY - h * 0.012 }));
    set(J.leftEar, { x: cx - h * 0.045, y: headY }); set(J.rightEar, { x: cx + h * 0.045, y: headY });
    set(J.mouthLeft, { x: cx - h * 0.015, y: headY + h * 0.03 }); set(J.mouthRight, { x: cx + h * 0.015, y: headY + h * 0.03 });
    set(J.leftShoulder, sh.l); set(J.rightShoulder, sh.r);
    set(J.leftHip, hip.l); set(J.rightHip, hip.r);
    set(J.leftKnee, knee.l); set(J.rightKnee, knee.r);
    set(J.leftAnkle, ankle.l); set(J.rightAnkle, ankle.r);
    set(J.leftHeel, { x: ankle.l.x + h * 0.01, y: ankle.l.y + h * 0.02 }); set(J.rightHeel, { x: ankle.r.x - h * 0.01, y: ankle.r.y + h * 0.02 });
    set(J.leftFoot, { x: ankle.l.x - h * 0.04, y: ankle.l.y + h * 0.03 }); set(J.rightFoot, { x: ankle.r.x + h * 0.04, y: ankle.r.y + h * 0.03 });
    const arm = (s: Vec, w: Vec, side: -1 | 1, e: number, wr: number, ix: number, pk: number, th: number) => {
      const m = { x: (s.x + w.x) / 2, y: (s.y + w.y) / 2 };
      set(e, { x: m.x + side * h * 0.04, y: m.y + h * 0.02 });
      const dx = w.x - m.x, dy = w.y - m.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      // place the wrist so the rig's palm estimate (wrist + 1.4·(knuckles − wrist)) lands on the hand target
      const wrist = { x: w.x - ux * h * 0.05, y: w.y - uy * h * 0.05 };
      set(wr, wrist);
      const kn = { x: wrist.x + ux * h * 0.036, y: wrist.y + uy * h * 0.036 };
      set(ix, { x: kn.x - uy * h * 0.01, y: kn.y + ux * h * 0.01 });
      set(pk, { x: kn.x + uy * h * 0.01, y: kn.y - ux * h * 0.01 });
      set(th, { x: wrist.x - uy * h * 0.02, y: wrist.y + ux * h * 0.02 });
    };
    arm(sh.l, this.hands[0], -1, J.leftElbow, J.leftWrist, J.leftIndex, J.leftPinky, J.leftThumb);
    arm(sh.r, this.hands[1], 1, J.rightElbow, J.rightWrist, J.rightIndex, J.rightPinky, J.rightThumb);

    const n = pts.map((p) => map.fromScreen(p.x, p.y));
    return { x: n.map((p) => p.x), y: n.map((p) => p.y), vis: n.map(() => 0.99) };
  }
}
