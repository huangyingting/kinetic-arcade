"use client";
// Mirrors the original app's vision bootstrap:
//  • self-hosted wasm + .task files, fetched as buffers with progress
//  • cached in the Cache API so the device works offline after first load
//  • one PoseLandmarker singleton per model variant, numPoses via setOptions
//  • try GPU delegate first, fall back to CPU on failure
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { asset } from "@/lib/site";

export type PoseModel = "lite" | "full" | "heavy";
export type Delegate = "GPU" | "CPU";

const CACHE = "vision-assets-v1";
const WASM_BASE = asset("/mediapipe/wasm");

// ── download progress store (read with useSyncExternalStore) ───────────────
export interface Progress { loaded: number; total: number }
const inflight = new Map<string, Progress>();
let snapshot: Progress | null = null;
const listeners = new Set<() => void>();
function emit() {
  let loaded = 0, total = 0;
  for (const p of inflight.values()) { loaded += p.loaded; total += p.total; }
  snapshot = inflight.size ? { loaded, total } : null;
  listeners.forEach((l) => l());
}
export const progressStore = {
  subscribe(l: () => void) { listeners.add(l); return () => void listeners.delete(l); },
  get: () => snapshot,
};

export async function fetchAsset(path: string): Promise<Uint8Array> {
  const cache = "caches" in globalThis ? await caches.open(CACHE).catch(() => null) : null;
  const hit = await cache?.match(path);
  if (hit) return new Uint8Array(await hit.arrayBuffer());

  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(path);
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} for ${path}`), { status: res.status });
      const total = Number(res.headers.get("content-length")) || 0;
      const reader = res.body!.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0, lastEmit = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        const now = performance.now();
        if (now - lastEmit > 120) { lastEmit = now; inflight.set(path, { loaded, total }); emit(); }
      }
      const buf = new Uint8Array(loaded);
      let off = 0;
      for (const c of chunks) { buf.set(c, off); off += c.length; }
      await cache?.put(path, new Response(buf.slice()));
      return buf;
    } catch (e) {
      lastErr = e;
      if ((e as { status?: number }).status) break; // HTTP errors won't fix themselves
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    } finally {
      inflight.delete(path); emit();
    }
  }
  throw lastErr;
}

let fileset: ReturnType<typeof FilesetResolver.forVisionTasks> | null = null;
function getFileset() {
  if (!fileset) {
    const p = FilesetResolver.forVisionTasks(WASM_BASE);
    fileset = p;
    p.catch(() => { if (fileset === p) fileset = null; });
  }
  return fileset;
}

async function withDelegate<T>(make: (d: Delegate) => Promise<T>, onPick?: (d: Delegate) => void) {
  try {
    const r = await make("GPU"); onPick?.("GPU"); return r;
  } catch (e) {
    console.warn("[vision] GPU unavailable, falling back to CPU:", e);
    const r = await make("CPU"); onPick?.("CPU"); return r;
  }
}

interface Slot { model: PoseModel; numPoses: number; delegate: Delegate | null; task: Promise<PoseLandmarker> }
let slot: Slot | null = null;

export function currentDelegate() { return slot?.delegate ?? null; }

export async function getPoseLandmarker(model: PoseModel, numPoses: number): Promise<PoseLandmarker> {
  if (slot && slot.model !== model) {
    const old = slot.task; slot = null;
    old.then((t) => t.close()).catch(() => {});
  }
  if (!slot) {
    const s: Slot = { model, numPoses, delegate: null, task: null! };
    s.task = Promise.all([getFileset(), fetchAsset(asset(`/models/pose_landmarker_${model}.task`))]).then(([fs, buf]) =>
      withDelegate(
        (delegate) =>
          PoseLandmarker.createFromOptions(fs, {
            baseOptions: { modelAssetBuffer: buf, delegate },
            runningMode: "VIDEO",
            numPoses,
            minPoseDetectionConfidence: 0.5,
            minPosePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
        (d) => (s.delegate = d),
      ),
    );
    s.task.catch(() => { if (slot === s) slot = null; });
    slot = s;
  }
  const s = slot, lm = await s.task;
  if (s.numPoses !== numPoses) { s.numPoses = numPoses; await lm.setOptions({ numPoses }); }
  return lm;
}

/** Warm the model during idle time (e.g. while the user browses the game page). */
export function preloadPose(model: PoseModel) {
  // Respect Data Saver: the model is several MB, fetch it only when the player presses Start.
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const run = () => void getPoseLandmarker(model, 1).catch(() => {});
  if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}
