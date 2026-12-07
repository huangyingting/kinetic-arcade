"use client";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";

/** One landmark, normalised to the video frame; visibility 0..1. */
export interface Landmark { x: number; y: number; visibility?: number }
export interface VisionFrame { poses: Landmark[][]; seq: number; time: number }

/** A pose detector: synchronous (MediaPipe VIDEO mode) or async (ONNX Runtime). */
export type Detect = (video: HTMLVideoElement, ts: number) => Landmark[][] | Promise<Landmark[][]>;

export const mediapipeDetect = (pose: PoseLandmarker): Detect => (v, ts) => pose.detectForVideo(v, ts).landmarks;

/**
 * Runs pose detection once per *new* camera frame (not per display frame),
 * with strictly increasing timestamps as MediaPipe's VIDEO mode requires.
 * Async detectors never overlap: frames that arrive while one is in flight are skipped.
 */
export class VisionLoop {
  frame: VisionFrame = { poses: [], seq: 0, time: 0 };
  fps = 0;
  private raf = 0;
  private lastVideoTime = -1;
  private lastTs = 0;
  private window: number[] = [];
  private busy = false;
  private live = false;

  constructor(private video: HTMLVideoElement, private detect: Detect) {}

  start() {
    this.stop();
    this.live = true;
    const tick = () => { this.raf = requestAnimationFrame(tick); this.step(); };
    tick();
  }
  stop() { this.live = false; cancelAnimationFrame(this.raf); }

  private step() {
    const v = this.video;
    if (this.busy || v.readyState < 2 || v.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = v.currentTime;
    let ts = performance.now();
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;
    let r: Landmark[][] | Promise<Landmark[][]>;
    try { r = this.detect(v, ts); } catch (e) { console.warn("[vision] detect failed:", e); return; }
    if (r instanceof Promise) {
      this.busy = true;
      r.then((poses) => { if (this.live) this.publish(poses, ts); })
        .catch((e) => console.warn("[vision] detect failed:", e))
        .finally(() => { this.busy = false; });
    } else this.publish(r, ts);
  }

  private publish(poses: Landmark[][], ts: number) {
    this.frame = { poses, seq: this.frame.seq + 1, time: ts };
    this.window.push(ts);
    while (this.window.length && ts - this.window[0] > 1000) this.window.shift();
    this.fps = this.window.length;
  }
}

export async function openCamera(deviceId?: string): Promise<MediaStream> {
  // mediaDevices is undefined outside secure contexts (plain http on a LAN IP, for example).
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("Camera API unavailable (needs HTTPS)", "NoMediaDevices");
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      deviceId: deviceId ? { exact: deviceId } : undefined,
      width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 },
      facingMode: "user",
    },
  });
}
