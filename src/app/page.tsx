import Link from "next/link";
import { GAMES } from "@/games/catalog";
import { GameCard } from "@/components/GameCard";
import { BoardPreview } from "@/components/Leaderboard";
import { Rankings } from "@/components/Rankings";

const STEPS = [
  { t: "Open the site", d: "Any computer with a webcam works. For a whole class, plug into a projector or TV." },
  { t: "Step back", d: "Stand 2–3 m from the camera so it can see you head to toe. Run the one-minute device check first." },
  { t: "Move", d: "Jump, wave, squat. Your character copies you, and a friendly voice explains what to do." },
];

export default function Home() {
  return (
    <main className="mx-auto max-w-6xl px-5">
      <section className="py-16 text-center">
        <h1 className="text-5xl font-black leading-tight md:text-6xl">
          {GAMES.length} motion games<br /><span className="text-brand">kids play with a webcam</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-ink/70">
          For ages 3 to 18. Kids stand in front of a computer or projector and jump, run, wave and squat,
          and the game moves with them. It runs in the browser: no controller, nothing to install.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/games" className="btn-primary text-lg">Play free →</Link>
          <Link href="/play/fruit-chop?demo=1" className="btn-ghost text-lg">Watch a demo</Link>
        </div>
        <p className="mt-3 text-sm text-ink/50">Try two rounds without signing in.</p>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <div key={s.t} className="card">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-brand font-black text-white">{i + 1}</div>
            <h3 className="mt-3 text-xl font-black">{s.t}</h3>
            <p className="mt-1 text-ink/70">{s.d}</p>
          </div>
        ))}
      </section>

      <section className="mt-16">
        <div className="flex items-end justify-between">
          <h2 className="text-3xl font-black">Popular games</h2>
          <Link href="/games" className="font-bold text-brand">All games →</Link>
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {GAMES.slice(0, 6).map((g) => <GameCard key={g.id} g={g} />)}
        </div>
      </section>

      <section className="mt-16 grid gap-5 md:grid-cols-2">
        <BoardPreview kind="family" title="🏠 Families" />
        <BoardPreview kind="class" title="🏫 Classes" />
      </section>

      <section className="mt-16">
        <h2 className="text-3xl font-black">Game rankings</h2>
        <Rankings />
      </section>

      <section className="mt-16 card">
        <h2 className="text-2xl font-black">Private by design</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-ink/70">
          <li>Pose detection runs on-device (MediaPipe, WebGPU/WebGL with CPU fallback). No video is uploaded.</li>
          <li>Accounts are for grown-ups. Kids play under a nickname stored only on this device.</li>
          <li>Only round results (game, score, stars, duration) are saved to a signed-in account.</li>
        </ul>
      </section>
    </main>
  );
}
