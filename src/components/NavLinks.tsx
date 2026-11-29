"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { STATIC } from "@/lib/site";

const LINKS = [
  { href: "/games", label: "Games", match: ["/games", "/game", "/play"] },
  ...(STATIC ? [] : [{ href: "/leaderboard", label: "Leaderboard", match: ["/leaderboard"] }]),
  { href: "/check", label: "Setup check", match: ["/check"] },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <div className="hidden items-center gap-1 text-sm sm:flex">
      {LINKS.map((l) => {
        const on = l.match.some((m) => path.startsWith(m));
        return (
          <Link key={l.href} href={l.href} className={`rounded-full px-3.5 py-1.5 transition ${on ? "bg-white/10 text-fg" : "text-mute hover:text-fg"}`}>
            {l.label}
          </Link>
        );
      })}
    </div>
  );
}
