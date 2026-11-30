import Link from "next/link";
import { GAMES, kcalFor, type Tag } from "@/games/catalog";
import { GameArt } from "@/components/GameArt";
import { GameCard } from "@/components/GameCard";
import { HeroDemo } from "@/components/HeroDemo";
import { BoardPreview } from "@/components/Leaderboard";
import { Rankings } from "@/components/Rankings";
import { STATIC } from "@/lib/site";

const GOALS: { tag: Tag; t: string; d: string; color: string }[] = [
  { tag: "cardio", t: "Burn", d: "Heart rate up, fast.", color: "#ff3d9a" },
  { tag: "strength", t: "Build", d: "Reps graded for depth and control.", color: "#ffb23d" },
  { tag: "reflex", t: "React", d: "Reaction time to the millisecond.", color: "#3df5ff" },
  { tag: "mobility", t: "Restore", d: "Balance, breath, stillness.", color: "#8b5cff" },
];

const STEPS = [
  { t: "Prop up a laptop", d: "Any webcam works. Cast to a TV for the full-size experience. Clear about 2 m of floor." },
  { t: "Step into frame", d: "The tracker locks onto 33 points on your body in about a second, no wearables needed." },
  { t: "Move. Get scored.", d: "Every punch, rep and dodge is detected live. Your stats, streaks and calories are saved to your account." },
];

export default function Home() {
  const totalKcal = GAMES.reduce((a, g) => a + kcalFor(g, g.duration), 0);
  return (
    <main className="overflow-x-clip">{/* the hero demo's glow bleeds past the viewport on phones */}
      {/* Hero */}
      <section className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-14 lg:grid-cols-[1fr_1.15fr] lg:pt-24">
        <div className="animate-rise">
          <p className="eyebrow">The webcam workout arcade</p>
          <h1 className="mt-5 font-display text-5xl font-bold leading-[1.02] md:text-7xl">
            Your body is<br />the <span className="bg-gradient-to-r from-lime via-cyan to-violet bg-clip-text text-transparent">controller.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-mute">
            Box to the beat, dodge lasers, race your reaction time, and get every squat graded. Short, intense games
            that track your whole body through a webcam. No app, no wearables, no gym.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/games" className="btn-primary !px-7 !py-3.5 text-base">Start a free round</Link>
            <Link href="/play/shadow-boxer?demo=1" className="btn-ghost !px-7 !py-3.5 text-base">Watch a demo</Link>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-mute">
            {[STATIC ? "Free, no sign-up" : "2 rounds free, no sign-up", "Video stays on your device", "Works in Chrome, Edge, Safari"].map((t) => (
              <li key={t} className="flex items-center gap-2"><span className="text-lime">✓</span>{t}</li>
            ))}
          </ul>
        </div>
        <HeroDemo />
      </section>

      {/* Numbers */}
      <section className="border-y border-line bg-panel/40">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-5 py-8 md:grid-cols-4">
          {[[`${GAMES.length}`, "games, one per training goal"], ["33", "body points tracked live"], ["0", "video frames uploaded"], [`${totalKcal}`, "kcal to play them all (70 kg)"]].map(([n, l]) => (
            <div key={l}><p className="font-display text-4xl font-bold">{n}</p><p className="mt-1 text-sm text-mute">{l}</p></div>
          ))}
        </div>
      </section>

      {/* Goals */}
      <section className="mx-auto max-w-7xl px-5 pt-24">
        <p className="eyebrow">Train with intent</p>
        <h2 className="mt-3 font-display text-4xl font-bold">Pick a goal. We&apos;ll pick the game.</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-4">
          {GOALS.map((x) => {
            const games = GAMES.filter((g) => g.tags.includes(x.tag));
            return (
              <Link key={x.tag} href={`/games?focus=${x.tag}`} className="group card relative overflow-hidden transition hover:border-white/20">
                <span className="absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-30 blur-2xl transition group-hover:opacity-60" style={{ background: x.color }} />
                <p className="font-display text-3xl font-bold" style={{ color: x.color }}>{x.t}</p>
                <p className="mt-2 text-sm text-mute">{x.d}</p>
                <p className="mt-6 text-xs text-mute">{games.map((g) => g.name).join(" · ")}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Lineup */}
      <section className="mx-auto max-w-7xl px-5 pt-24">
        <div className="flex items-end justify-between">
          <div>
            <p className="eyebrow">The lineup</p>
            <h2 className="mt-3 font-display text-4xl font-bold">Six games. Zero filler.</h2>
          </div>
          <Link href="/games" className="hidden text-sm font-semibold text-lime hover:underline sm:block">Browse all →</Link>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {GAMES.map((g, i) => <GameCard key={g.id} g={g} index={i} />)}
        </div>
      </section>

      {/* How */}
      <section className="mx-auto max-w-7xl px-5 pt-24">
        <p className="eyebrow">How it works</p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.t} className="card">
              <p className="font-display text-6xl font-bold text-white/10">0{i + 1}</p>
              <h3 className="mt-2 font-display text-xl font-bold">{s.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-mute">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Community */}
      {!STATIC && <section className="mx-auto max-w-7xl px-5 pt-24">
        <p className="eyebrow">This week</p>
        <h2 className="mt-3 font-display text-4xl font-bold">Live boards</h2>
        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <BoardPreview title="Calorie burn" sub="Active kcal this week, all games" q={{ period: "week", metric: "kcal" }} href="/leaderboard" />
          <BoardPreview title="Shadow Boxer high scores" sub="Best single round this week" q={{ period: "week", game: "shadow-boxer" }} href="/leaderboard?game=shadow-boxer" />
        </div>
        <div className="mt-5"><Rankings /></div>
      </section>}

      {/* Privacy + CTA */}
      <section className="mx-auto max-w-7xl px-5 pt-24">
        <div className="relative overflow-hidden rounded-[2rem] border border-line bg-panel p-10 md:p-14">
          <div className="absolute inset-y-0 right-0 hidden w-1/2 opacity-60 md:block">
            <GameArt g={GAMES[2]} className="h-full w-full" />
            <div className="absolute inset-0 bg-gradient-to-r from-panel to-transparent" />
          </div>
          <div className="relative max-w-xl">
            <p className="eyebrow">Private by design</p>
            <h2 className="mt-3 font-display text-4xl font-bold">Your camera feed never leaves the room.</h2>
            <p className="mt-4 leading-relaxed text-mute">
              Pose tracking runs on your GPU with MediaPipe, right inside the browser. We store only round results such as score, duration and calories, and only if you sign in.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/check" className="btn-primary">Run the 30-second setup check</Link>
              {!STATIC && <Link href="/login?mode=up" className="btn-ghost">Create free account</Link>}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
