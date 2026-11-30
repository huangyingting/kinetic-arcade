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
          <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined} className={`rounded-full px-3.5 py-1.5 transition ${on ? "bg-white/10 text-fg" : "text-mute hover:text-fg"}`}>
            {l.label}
          </Link>
        );
      })}
    </div>
  );
}

/** Phones: the same links as a second header row (the inline list is hidden below `sm`). */
export function MobileNav() {
  const path = usePathname();
  return (
    <div className="flex gap-1 overflow-x-auto px-3 pb-2 text-sm sm:hidden">
      {LINKS.map((l) => {
        const on = l.match.some((m) => path.startsWith(m));
        return (
          <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}
            className={`shrink-0 rounded-full px-3.5 py-1.5 ${on ? "bg-white/10 text-fg" : "text-mute"}`}>
            {l.label}
          </Link>
        );
      })}
    </div>
  );
}
