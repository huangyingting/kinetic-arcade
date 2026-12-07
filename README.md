# KINETIC: the webcam workout arcade

Webcam motion games for adults, built on the architecture reverse-engineered from [dongdongpark.com](https://dongdongpark.com) (a kids' product) with original games and UI. Next.js 16, React 19, TypeScript. All pose detection runs on-device.

## Games

| Game | Goal | Detects | Key stats | MET |
|---|---|---|---|---|
| Shadow Boxer | Cardio / timing | fast palm strikes through beat-timed pads; double-fist guard | accuracy, peak speed (m/s), combo, blocks | 7.8 |
| Reflex Grid | Reaction | palm touch on lit nodes, decoys | avg / best reaction (ms) | 4.0 |
| Laser Run | Agility | jump, squat, lateral step vs a re-centring baseline | gates cleared, streak, distance | 7.0 |
| Squat Forge | Strength | squat depth (own standing baseline) and descent tempo | reps, perfect reps, depth %, controlled % | 5.0 |
| Zen Flow | Mobility | arm targets + leg predicates (stance width, knee angle, foot lift), stillness | poses held, steadiness, longest hold | 2.8 |
| HIIT Blitz | Conditioning | jacks, squats, alternating high knees, overhead press | reps per station, reps/min | 8.0 |

Calories are `MET × kg × hours`, computed server-side from the account's body weight (guests set it locally).

## What the original runs (reverse-engineered from its public bundles)

| Layer | Original | Here |
|---|---|---|
| Frontend | Vite + React SPA, TanStack Router/Query, Tailwind, Lingui i18n (12 languages) | Next.js 16 App Router (Cache Components, PPR), Tailwind v4 |
| Vision model | **MediaPipe Tasks Vision**: `pose_landmarker_{lite,full,heavy}.task` (stock Google float16, same byte sizes), plus `hand_landmarker` and `face_landmarker` (with blendshapes) for some games | `@mediapipe/tasks-vision` 1.3, same three pose models; plus MoveNet MultiPose (ONNX Runtime Web) for 3–4 player rounds |
| Model runtime | wasm self-hosted on `img.dongdongpark.com`, GPU delegate → CPU fallback, `VIDEO` mode, conf 0.5/0.5/0.5 | Same (`src/lib/vision/loader.ts`) |
| Rendering | Hand-written Canvas 2D engine, no game framework | Same (`src/lib/engine`) |
| Voice | Pre-rendered TTS packs (`voice/*.bin`) per game and language | Web Speech API |
| API | `api.dongdongpark.com/v1/*` behind Cloudflare, ~120 endpoints | Next route handlers `/api/v1/*` |
| Auth | **Better Auth** (email+password, email OTP, phone OTP, Google One Tap, admin plugin) | Better Auth (email+password, optional Google) |
| Live boards | Server-Sent Events `/v1/leaderboard/stream` | Same, SSE |
| Server-side AI | **DeepSeek** (named in the privacy policy) for the "AI growth report" and AI tools | Any OpenAI-compatible API (`AI_BASE_URL` / `AI_MODEL` / `AI_API_KEY`), DeepSeek by default |
| Payments, email | Stripe, Resend | not implemented |

## Run it
```bash
npm install            # postinstall copies the wasm and downloads the models into public/
cp .env.example .env.local   # set BETTER_AUTH_SECRET
npm run db:push        # creates the SQLite schema (local.db)
npm run dev
```
Use Chrome, Edge or Safari and stand 1.5–3 m from the camera. Or add `?demo=1` to any `/play/<id>` URL to watch a bot play without a camera.

## Static build (GitHub Pages)

`.github/workflows/pages.yml` publishes a static export on every push to `main`.
Locally: `NEXT_PUBLIC_BASE_PATH=/<repo> ./scripts/build-pages.sh` writes `./out`.

The static build sets `NEXT_PUBLIC_STATIC=1`. It moves the API routes aside for the
build and turns off Cache Components/PPR, which can't run in export mode. All six
games, demo mode, the setup check and local best scores still work. Accounts, live
leaderboards and the AI coach need the server, so those pages show a notice instead.

## Pose models
| Players | Tracker | Download | Notes |
|---|---|---|---|
| 1–2 | MediaPipe Pose Landmarker lite / full / heavy (setting, default full) | 5.8 / 9.4 / 30.7 MB | 33 landmarks, GPU delegate with CPU fallback, temporal tracking |
| 3–4 | MoveNet MultiPose Lightning, fp32 ONNX on ONNX Runtime Web | ~19 MB model + ~7 MB runtime (gzipped) | one pass for up to 6 people, WebGPU with wasm fallback; 17 keypoints, hand/foot tips extrapolated |

The comparison behind this choice (MediaPipe vs MoveNet vs RTMO vs YOLOv8-pose: speed, accuracy, licence, packaging) is in [issue #1](https://github.com/huangyingting/kinetic-arcade/issues/1); LLM provider options for the AI coach are in [issue #2](https://github.com/huangyingting/kinetic-arcade/issues/2).

## Layout
```
src/lib/vision/   loader (asset caching, delegate fallback), loop (per-camera-frame detection, sync or async
                  detectors), movenet (3–4 player tracker, COCO-17 → BlazePose-33 adapter), landmarks
src/lib/engine/   rig (tracking, smoothing, body model, jump/squat/jack events), moves (latches, high knees,
                  reach/speed), draw (neon canvas kit), runner (HUD, avatar), bot, fx, audio
src/games/        catalog (metadata, MET, star thresholds; server-safe) and 6 game modules
src/components/   HeroDemo (the real engine playing itself on the landing page), GameArt (SVG art), boards
src/app/api/      auth, rounds, leaderboard (+SSE stream), rankings, me/summary, me/reports (AI)
```
A game module exports `{ backdrop, create(ctx) → { update, draw, ai?, dispose? } }`, the same contract the original uses. `ai()` drives the demo bot.

## Notes
- The SSE fan-out uses an in-process EventEmitter. With more than one server instance, swap it for Redis pub/sub.
- Star thresholds were calibrated against the demo bot, which plays near-perfectly. Every bot round reaches 3★ on Standard (Squat Forge and Zen Flow were run on Pro). The thresholds are set for real players scoring well below the bot. Retune them with real data.
- Leaderboards: global (kcal / minutes / stars / rounds, week or all-time) and per-game best single round, both pushed live over SSE.
