"use client";
import Link from "next/link";
import { STATIC } from "@/lib/site";
import { useSession } from "@/lib/auth-client";

export function AuthButton() {
  return STATIC ? <DemoChip /> : <Account />;
}

function DemoChip() {
  return <span className="chip" title="Static GitHub Pages build: progress is saved in this browser only">Demo build · local progress</span>;
}

function Account() {
  const { data, isPending } = useSession();
  if (isPending) return <span className="inline-block h-9 w-24" />;
  if (!data) return (
    <div className="flex items-center gap-2">
      <Link href="/login" className="hidden text-sm text-mute hover:text-fg sm:inline">Sign in</Link>
      <Link href="/login?mode=up" className="btn-primary !px-4 !py-2">Join free</Link>
    </div>
  );
  return (
    <Link href="/account" className="flex items-center gap-2 rounded-full border border-line bg-white/5 py-1 pl-1 pr-4 text-sm hover:bg-white/10">
      <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-lime to-cyan text-xs font-bold text-black">
        {data.user.name.slice(0, 1).toUpperCase()}
      </span>
      {data.user.name}
    </Link>
  );
}
