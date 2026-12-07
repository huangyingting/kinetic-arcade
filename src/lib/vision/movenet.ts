"use client";
// Optional multi-person tracker: MoveNet MultiPose Lightning (Apache-2.0) on ONNX Runtime Web.
//
// Why it exists: MediaPipe Pose runs a landmark pass per person, so it is the best choice for
// 1–2 players but scales poorly beyond that. MoveNet MultiPose detects up to 6 people in one
// pass at a fixed cost. It outputs the 17 COCO keypoints; `toBlaze` synthesises the extra
// BlazePose points the engine reads (hand/foot tips, face detail) so games need no changes.
//
// ONNX Runtime is self-hosted under /ort (see scripts/setup-vision.mjs) and imported at
// runtime, outside the bundler. It tries WebGPU first and falls back to wasm (CPU).
import type * as Ort from "onnxruntime-web";
import { asset } from "@/lib/site";
import { fetchAsset } from "./loader";
import { J, LANDMARK_COUNT } from "./landmarks";
import type { Landmark } from "./loop";

export const MOVENET_MAX_POSES = 6;
const LONG_SIDE = 256; // MoveNet MultiPose: long side 256, both sides multiples of 32
const MIN_POSE_SCORE = 0.25;
const C = { nose: 0, lEye: 1, rEye: 2, lEar: 3, rEar: 4, lSh: 5, rSh: 6, lEl: 7, rEl: 8, lWr: 9, rWr: 10, lHip: 11, rHip: 12, lKnee: 13, rKnee: 14, lAnk: 15, rAnk: 16 };

type OrtModule = typeof Ort;
export type MoveNetBackend = "WebGPU" | "WASM";

export class MoveNet {
  private canvas: OffscreenCanvas | HTMLCanvasElement | null = null;
  private g: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null;
  private dims = { w: 0, h: 0, inW: 0, inH: 0, k: 1 };
  private buf = new Int32Array(0);

  constructor(private ort: OrtModule, private session: Ort.InferenceSession, readonly backend: MoveNetBackend) {}

  private prepare(vw: number, vh: number) {
    const d = this.dims;
    if (d.w === vw && d.h === vh && this.g) return;
    const k = LONG_SIDE / Math.max(vw, vh);
    const inW = Math.ceil((vw * k) / 32) * 32, inH = Math.ceil((vh * k) / 32) * 32;
    this.dims = { w: vw, h: vh, inW, inH, k };
    this.canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(inW, inH) : Object.assign(document.createElement("canvas"), { width: inW, height: inH });
    this.g = this.canvas.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
    this.buf = new Int32Array(inW * inH * 3);
  }

  /** Detects up to `maxPoses` people; landmarks are normalised to the video frame (BlazePose order). */
  async detect(video: HTMLVideoElement, maxPoses: number): Promise<Landmark[][]> {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return [];
    this.prepare(vw, vh);
    const { inW, inH, k } = this.dims, g = this.g!, buf = this.buf;
    // Letterbox: frame at top-left, black padding right/bottom so the aspect ratio is kept.
    g.fillStyle = "#000"; g.fillRect(0, 0, inW, inH);
    g.drawImage(video, 0, 0, vw * k, vh * k);
    const px = g.getImageData(0, 0, inW, inH).data;
    for (let i = 0, n = inW * inH; i < n; i++) { buf[i * 3] = px[i * 4]; buf[i * 3 + 1] = px[i * 4 + 1]; buf[i * 3 + 2] = px[i * 4 + 2]; }

    const out = await this.session.run({ input: new this.ort.Tensor("int32", buf, [1, inH, inW, 3]) });
    const d = out.output_0.data as Float32Array;
    const sx = inW / (vw * k), sy = inH / (vh * k); // input-normalised -> frame-normalised
    const people: { score: number; lm: Landmark[] }[] = [];
    for (let p = 0; p < MOVENET_MAX_POSES; p++) {
      const o = p * 56, score = d[o + 55];
      if (score < MIN_POSE_SCORE) continue;
      people.push({ score, lm: toBlaze((j) => [d[o + j * 3 + 1] * sx, d[o + j * 3] * sy, d[o + j * 3 + 2]]) });
    }
    return people.sort((a, b) => b.score - a.score).slice(0, maxPoses).map((p) => p.lm);
  }

  close() { void this.session.release().catch(() => {}); }
}

/**
 * COCO-17 -> BlazePose-33. Points MoveNet lacks are extrapolated from the limb they sit on:
 * finger landmarks continue the forearm (the rig puts the palm ~0.5 forearm past the wrist,
 * which matches BlazePose on real footage), foot landmarks continue the shin.
 * MoveNet keypoint scores run lower than BlazePose visibility (0.3 is its own "seen" cut-off),
 * so they are rescaled to keep the rig's 0.5 threshold meaningful.
 */
export function toBlaze(kp: (j: number) => [number, number, number]): Landmark[] {
  const out: Landmark[] = Array.from({ length: LANDMARK_COUNT }, () => ({ x: 0, y: 0, visibility: 0 }));
  const vis = (s: number) => Math.min(1, s / 0.6);
  const set = (j: number, x: number, y: number, s: number) => { out[j] = { x, y, visibility: vis(s) }; };
  const copy = (j: number, c: number) => { const [x, y, s] = kp(c); set(j, x, y, s); };
  const along = (j: number, from: number, to: number, t: number, side = 0) => {
    const [ax, ay, as] = kp(from), [bx, by, bs] = kp(to), dx = bx - ax, dy = by - ay;
    set(j, bx + dx * t - dy * side, by + dy * t + dx * side, Math.min(as, bs));
  };

  copy(J.nose, C.nose); copy(J.leftEye, C.lEye); copy(J.rightEye, C.rEye); copy(J.leftEar, C.lEar); copy(J.rightEar, C.rEar);
  copy(J.leftShoulder, C.lSh); copy(J.rightShoulder, C.rSh); copy(J.leftElbow, C.lEl); copy(J.rightElbow, C.rEl);
  copy(J.leftWrist, C.lWr); copy(J.rightWrist, C.rWr); copy(J.leftHip, C.lHip); copy(J.rightHip, C.rHip);
  copy(J.leftKnee, C.lKnee); copy(J.rightKnee, C.rKnee); copy(J.leftAnkle, C.lAnk); copy(J.rightAnkle, C.rAnk);

  // Face detail: inner/outer eye corners on the eye line, mouth corners below the nose.
  const [lex, ley, les] = kp(C.lEye), [rex, rey, res] = kp(C.rEye), [nx, ny, ns] = kp(C.nose);
  const ex = (rex - lex) * 0.18, ey = (rey - ley) * 0.18;
  set(J.leftEyeInner, lex + ex, ley + ey, les); set(J.leftEyeOuter, lex - ex, ley - ey, les);
  set(J.rightEyeInner, rex - ex, rey - ey, res); set(J.rightEyeOuter, rex + ex, rey + ey, res);
  const emx = (lex + rex) / 2, emy = (ley + rey) / 2, mx = nx + (nx - emx) * 0.6, my = ny + (ny - emy) * 0.6;
  set(J.mouthLeft, mx - (rex - lex) * 0.3, my - (rey - ley) * 0.3, ns); set(J.mouthRight, mx + (rex - lex) * 0.3, my + (rey - ley) * 0.3, ns);

  // Hands: continue elbow->wrist.
  along(J.leftIndex, C.lEl, C.lWr, 0.4, 0.04); along(J.leftPinky, C.lEl, C.lWr, 0.34, -0.06); along(J.leftThumb, C.lEl, C.lWr, 0.22, 0.1);
  along(J.rightIndex, C.rEl, C.rWr, 0.4, -0.04); along(J.rightPinky, C.rEl, C.rWr, 0.34, 0.06); along(J.rightThumb, C.rEl, C.rWr, 0.22, -0.1);
  // Feet: continue knee->ankle (toes point roughly at the camera, so "below the ankle" on screen).
  along(J.leftHeel, C.lKnee, C.lAnk, 0.1); along(J.rightHeel, C.rKnee, C.rAnk, 0.1);
  along(J.leftFoot, C.lKnee, C.lAnk, 0.2); along(J.rightFoot, C.rKnee, C.rAnk, 0.2);
  return out;
}

let loading: Promise<MoveNet> | null = null;

/** Lazily loads ONNX Runtime + the MoveNet model (cached in the Cache API like the MediaPipe models). */
export function getMoveNet(): Promise<MoveNet> {
  if (!loading) {
    const p = (async () => {
      const url = new URL(asset("/ort/ort.webgpu.min.mjs"), location.href).href;
      const ort = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)) as OrtModule;
      ort.env.wasm.wasmPaths = new URL(asset("/ort/"), location.href).href;
      ort.env.wasm.numThreads = 1; // static hosts can't send COOP/COEP, so no SharedArrayBuffer threads
      ort.env.logLevel = "error";
      const model = await fetchAsset(asset("/models/movenet_multipose_lightning.onnx"));
      if ("gpu" in navigator) {
        try {
          return new MoveNet(ort, await ort.InferenceSession.create(model, { executionProviders: ["webgpu"], logSeverityLevel: 3 }), "WebGPU");
        } catch (e) { console.warn("[vision] WebGPU unavailable for MoveNet, using wasm:", e); }
      }
      return new MoveNet(ort, await ort.InferenceSession.create(model, { executionProviders: ["wasm"], logSeverityLevel: 3 }), "WASM");
    })();
    p.catch(() => { if (loading === p) loading = null; });
    loading = p;
  }
  return loading;
}
