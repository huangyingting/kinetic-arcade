# MotionPark

A reimplementation of the architecture behind [dongdongpark.com](https://dongdongpark.com): webcam motion games for kids, built with Next.js 16, React 19 and TypeScript. All pose detection runs on-device.

## What the original runs (reverse-engineered from its public bundles)

| Layer | Original | Here |
|---|---|---|
| Frontend | Vite + React SPA, TanStack Router/Query, Tailwind, Lingui i18n (12 languages) | Next.js 16 App Router (Cache Components, PPR), Tailwind v4 |
| Vision model | **MediaPipe Tasks Vision**: `pose_landmarker_{lite,full,heavy}.task` (stock Google float16, same byte sizes), plus `hand_landmarker` and `face_landmarker` (with blendshapes) for some games | `@mediapipe/tasks-vision` 1.2, same three pose models |
| Model runtime | wasm self-hosted on `img.dongdongpark.com`, GPU delegate → CPU fallback, `VIDEO` mode, conf 0.5/0.5/0.5 | Same (`src/lib/vision/loader.ts`) |
| Rendering | Hand-written Canvas 2D engine, no game framework | Same (`src/lib/engine`) |
| Voice | Pre-rendered TTS packs (`voice/*.bin`) per game and language | Web Speech API |
| API | `api.dongdongpark.com/v1/*` behind Cloudflare, ~120 endpoints | Next route handlers `/api/v1/*` |
| Auth | **Better Auth** (email+password, email OTP, phone OTP, Google One Tap, admin plugin) | Better Auth (email+password, optional Google) |
| Live boards | Server-Sent Events `/v1/leaderboard/stream` | Same, SSE |
| Server-side AI | **DeepSeek** (named in the privacy policy) for the "AI growth report" and AI tools | DeepSeek via its OpenAI-compatible API |
| Payments, email | Stripe, Resend | not implemented |

## Run it
```bash
npm install            # postinstall copies the wasm and downloads the models into public/
cp .env.example .env.local   # set BETTER_AUTH_SECRET
npm run db:push        # creates the SQLite schema (local.db)
npm run dev
```
Use Chrome or Edge, stand 1.5–3 m from the camera, or add `?demo=1` to any `/play/<id>` URL to watch a bot play without a camera.

## Layout
```
src/lib/vision/   loader (asset caching, delegate fallback), loop (per-camera-frame detection), landmarks
src/lib/engine/   rig (tracking, smoothing, body model, jump/squat/jack events), runner, bot, fx, audio
src/games/        catalog (metadata + star thresholds, server-safe) and 5 game modules
src/app/api/      auth, rounds, leaderboard (+SSE stream), rankings, me/summary, me/reports (AI)
```
A game module exports `{ backdrop, create(ctx) → { update, draw, ai?, dispose? } }`, the same contract the original uses. `ai()` drives the demo bot.

## Notes
- The SSE fan-out uses an in-process EventEmitter. With more than one server instance, swap it for Redis pub/sub.
- Star thresholds are first guesses. Tune them with real data from `/api/v1/rankings` (the "easiest" and "hardest" lists).
