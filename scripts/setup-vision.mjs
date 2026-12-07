// Copies the MediaPipe wasm runtime out of node_modules and downloads the
// landmarker models into /public, so the app self-hosts every byte the
// vision pipeline needs (same approach as the original site's `npm run setup`).
import { copyFile, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const wasmSrc = join(root, "node_modules/@mediapipe/tasks-vision/wasm");
const wasmDst = join(root, "public/mediapipe/wasm");
const modelDst = join(root, "public/models");
// ONNX Runtime Web (WebGPU build, wasm fallback inside) for the optional multi-person tracker.
// Served as plain static files and imported at runtime, so the bundler never touches it.
const ortSrc = join(root, "node_modules/onnxruntime-web/dist");
const ortDst = join(root, "public/ort");
const ORT_FILES = ["ort.webgpu.min.mjs", "ort-wasm-simd-threaded.asyncify.mjs", "ort-wasm-simd-threaded.asyncify.wasm"];

const BASE = "https://storage.googleapis.com/mediapipe-models";
const MODELS = {
  "pose_landmarker_lite.task": `${BASE}/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task`,
  "pose_landmarker_full.task": `${BASE}/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task`,
  "pose_landmarker_heavy.task": `${BASE}/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task`,
  // MoveNet MultiPose Lightning (Apache-2.0), ONNX export. Only the fp32 file is usable:
  // the fp16/int8 exports in the same repo return zero-confidence garbage (see the model issue).
  "movenet_multipose_lightning.onnx": "https://huggingface.co/Xenova/movenet-multipose-lightning/resolve/main/onnx/model.onnx",
};

await mkdir(wasmDst, { recursive: true });
await mkdir(modelDst, { recursive: true });
await mkdir(ortDst, { recursive: true });

for (const f of ORT_FILES) {
  await copyFile(join(ortSrc, f), join(ortDst, f));
  console.log(`ort    ${f}`);
}

for (const f of await readdir(wasmSrc)) {
  await copyFile(join(wasmSrc, f), join(wasmDst, f));
  console.log(`wasm   ${f}`);
}

for (const [name, url] of Object.entries(MODELS)) {
  const dst = join(modelDst, name);
  const have = await stat(dst).catch(() => null);
  if (have && have.size > 1_000_000) {
    console.log(`model  ${name} (cached)`);
    continue;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(dst, buf);
  console.log(`model  ${name} ${(buf.length / 1e6).toFixed(1)} MB`);
}
