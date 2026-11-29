import Link from "next/link";
import type { ReactNode } from "react";
import { STATIC } from "@/lib/site";

/** In the static (GitHub Pages) build, replaces pages that need the API server. */
export function ServerOnly({ feature, children }: { feature: string; children: ReactNode }) {
  if (!STATIC) return children;
  return (
    <div className="card mx-auto max-w-lg text-center">
      <p className="eyebrow">Static demo build</p>
      <p className="mt-3 font-display text-2xl font-bold">{feature} need the server build</p>
      <p className="mt-2 text-mute">This copy runs on GitHub Pages with no backend. Every game works, and your best scores are kept in this browser. Run the full Next.js app for accounts, live leaderboards and the AI coach.</p>
      <Link className="btn-primary mt-6" href="/games">Play the games</Link>
    </div>
  );
}
