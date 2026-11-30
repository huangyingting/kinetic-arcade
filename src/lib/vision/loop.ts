"use client";
import type { PoseLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";

export interface VisionFrame { poses: NormalizedLandmark[][]; seq: number; time: number }

/**
 * Runs pose detection once per *new* camera frame (not per display frame),
 * with strictly increasing timestamps as MediaPipe's VIDEO mode requires.
 */
export class VisionLoop {
  frame: VisionFrame = { poses: [], seq: 0, time: 0 };
  fps = 0;
  private raf = 0;
  private lastVideoTime = -1;
  private lastTs = 0;
  private window: number[] = [];

  constructor(private video: HTMLVideoElement, private pose: PoseLandmarker) {}

  start() {
    this.stop();
    const tick = () => { this.raf = requestAnimationFrame(tick); this.step(); };
    tick();
  }
  stop() { cancelAnimationFrame(this.raf); }

  private step() {
    const v = this.video;
    if (v.readyState < 2 || v.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = v.currentTime;
    let ts = performance.now();
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;
    try {
      const r = this.pose.detectForVideo(v, ts);
      this.frame = { poses: r.landmarks, seq: this.frame.seq + 1, time: ts };
    } catch (e) {
      console.warn("[vision] detect failed:", e);
      return;
    }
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
