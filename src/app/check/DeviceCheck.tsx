"use client";
import { useEffect, useRef, useState } from "react";
import { settings } from "@/lib/local";
import { J } from "@/lib/vision/landmarks";
import { currentDelegate, getPoseLandmarker, type PoseModel } from "@/lib/vision/loader";
import { openCamera } from "@/lib/vision/loop";

// VIDEO-mode landmarkers reject timestamps that don't strictly increase.
let lastTs = 0;
const ts = () => (lastTs = Math.max(performance.now(), lastTs + 1));

type Status = "wait" | "run" | "ok" | "warn" | "fail";
interface Item { status: Status; text: string }
const KEYS = ["camera", "light", "framing", "speed"] as const;
type Key = (typeof KEYS)[number];
const LABEL: Record<Key, string> = { camera: "Camera", light: "Lighting", framing: "Standing spot", speed: "Computer speed" };
const ICON: Record<Status, string> = { wait: "○", run: "◌", ok: "✅", warn: "⚠️", fail: "❌" };

export function DeviceCheck() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [items, setItems] = useState<Record<Key, Item>>(() => Object.fromEntries(KEYS.map((k) => [k, { status: "wait", text: "" }])) as Record<Key, Item>);
  const [running, setRunning] = useState(false);
  const set = (k: Key, v: Item) => setItems((s) => ({ ...s, [k]: v }));
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  async function run() {
    setRunning(true);
    KEYS.forEach((k) => set(k, { status: "wait", text: "" }));
    const v = videoRef.current!;
    // 1. Camera
    set("camera", { status: "run", text: "Asking for permission…" });
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const s = await openCamera(); streamRef.current = s; v.srcObject = s; await v.play();
      const st = s.getVideoTracks()[0].getSettings();
      set("camera", { status: "ok", text: `${st.width}×${st.height} @ ${Math.round(st.frameRate ?? 30)} fps` });
    } catch (e) {
      set("camera", { status: "fail", text: (e as Error).name === "NotAllowedError" ? "Camera permission was denied." : "No camera found." });
      return setRunning(false);
    }
    // 2. Light: mean luma of a downscaled frame
    const c = document.createElement("canvas"); c.width = 64; c.height = 36;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(v, 0, 0, 64, 36);
    const px = g.getImageData(0, 0, 64, 36).data;
    let luma = 0;
    for (let i = 0; i < px.length; i += 4) luma += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    luma /= px.length / 4;
    set("light", luma < 50 ? { status: "warn", text: "A bit dark. Turn on a light or face a window." } : luma > 220 ? { status: "warn", text: "Very bright. Avoid standing with a window behind you." } : { status: "ok", text: "Good light." });

    // 3. Speed benchmark, heavy → full → lite, keep the first that sustains the target fps.
    const camFps = streamRef.current!.getVideoTracks()[0].getSettings().frameRate ?? 30;
    const target = Math.max(10, Math.min(20, camFps * 0.7));
    const order: PoseModel[] = ["heavy", "full", "lite"];
    let chosen: PoseModel = "lite", lastFps = 0;
    let lm = null;
    for (const m of order) {
      set("speed", { status: "run", text: `Testing the ${m} model…` });
      try { lm = await getPoseLandmarker(m, 1); } catch { continue; }
      for (let i = 0; i < 5; i++) lm.detectForVideo(v, ts()); // warm-up
      const t0 = performance.now(); let n = 0;
      while (performance.now() - t0 < 1500) { lm.detectForVideo(v, ts()); n++; await new Promise((r) => requestAnimationFrame(r)); }
      lastFps = n / ((performance.now() - t0) / 1000);
      chosen = m;
      if (lastFps >= target) break;
    }
    settings.set({ poseModel: chosen });
    set("speed", { status: lastFps >= target ? "ok" : "warn", text: `${Math.round(lastFps)} fps on ${currentDelegate() ?? "?"}. Using the ${chosen} model${lastFps < target ? ". Movement may lag a little." : "."}` });

    // 4. Framing: watch for up to 10 s until head and both ankles are clearly visible.
    lm = await getPoseLandmarker(chosen, 1);
    set("framing", { status: "run", text: "Step back until your whole body is in view…" });
    const t1 = performance.now();
    let ok = false, upper = false;
    while (performance.now() - t1 < 10_000) {
      const r = lm.detectForVideo(v, ts());
      const p = r.landmarks[0];
      if (p) {
        const vis = (i: number) => (p[i].visibility ?? 0) > 0.6 && p[i].y > 0 && p[i].y < 1;
        upper = vis(J.nose) && vis(J.leftShoulder) && vis(J.rightShoulder);
        if (upper && vis(J.leftAnkle) && vis(J.rightAnkle)) { ok = true; break; }
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    set("framing", ok ? { status: "ok", text: "Head to toe in view. Perfect for every game." }
      : upper ? { status: "warn", text: "Upper body only. Fine for hand games; step back further for jumping games." }
      : { status: "fail", text: "Couldn't see you. Stand 2–3 m in front of the camera." });
    setRunning(false);
  }

  return (
    <>
      <h1 className="text-4xl font-black">Device check</h1>
      <p className="mt-2 text-ink/60">One minute: camera, light, where to stand, and which movement model this computer can run smoothly.</p>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <video ref={videoRef} playsInline muted className="aspect-video w-full -scale-x-100 rounded-3xl bg-ink object-cover" />
        <ul className="card space-y-3">
          {KEYS.map((k) => (
            <li key={k} className="flex gap-3">
              <span className="w-6 text-center">{ICON[items[k].status]}</span>
              <div><p className="font-black">{LABEL[k]}</p><p className="text-sm text-ink/60">{items[k].text}</p></div>
            </li>
          ))}
          <button className="btn-primary w-full" onClick={run} disabled={running}>{running ? "Checking…" : "Start check"}</button>
        </ul>
      </div>
    </>
  );
}
