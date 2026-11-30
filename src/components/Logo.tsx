import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-2.5">
      <span className="relative grid h-8 w-8 place-items-center rounded-xl bg-lime text-black shadow-[0_0_24px_-4px_var(--color-lime)]">
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="13" cy="4.5" r="2" /><path d="M6 11l4-3 4 2 3 4M10 8l-1 7-3 5M9 15l5 1 1 5" />
        </svg>
      </span>
      <span className="font-display text-lg font-bold tracking-tight">KINETIC</span>
    </Link>
  );
}
