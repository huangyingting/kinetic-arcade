"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { clampWeight } from "@/games/catalog";

export function LoginForm() {
  const q = useSearchParams(), router = useRouter();
  // Only same-origin paths. "//host" and "/\\host" are protocol-relative, and browsers strip
  // tabs/newlines (so "/\t/host" becomes "//host"): reject whitespace and backslashes outright.
  const raw = q.get("next") ?? "", next = /^\/(?!\/)[^\s\\]*$/.test(raw) ? raw : "/account";
  const [mode, setMode] = useState<"in" | "up">(q.get("mode") === "up" ? "up" : "in");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(fd: FormData) {
    setBusy(true); setErr(null);
    const email = String(fd.get("email")), password = String(fd.get("password"));
    const res = mode === "in"
      ? await authClient.signIn.email({ email, password })
      : await authClient.signUp.email({ email, password, name: String(fd.get("name") || email.split("@")[0]), weightKg: clampWeight(Number(fd.get("weight")) || 70) });
    setBusy(false);
    if (res.error) return setErr(res.error.message ?? "Something went wrong");
    router.push(next);
    router.refresh();
  }

  return (
    <div className="card !p-8">
      <p className="eyebrow">{mode === "in" ? "Welcome back" : "Join free"}</p>
      <h1 className="mt-2 font-display text-3xl font-bold">{mode === "in" ? "Sign in to KINETIC" : "Create your account"}</h1>
      <p className="mt-2 text-sm text-mute">{mode === "in" ? "Pick up your streak where you left off." : "Save every round, build streaks, climb the boards and get AI coaching."}</p>
      <form action={submit} className="mt-6 space-y-3">
        {mode === "up" && (
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <input name="name" aria-label="Display name" autoComplete="nickname" placeholder="Display name" className="input" maxLength={24} />
            <div className="relative"><input name="weight" aria-label="Body weight in kilograms" type="number" min={30} max={250} placeholder="70" className="input pr-10" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-mute">kg</span></div>
          </div>
        )}
        <input name="email" aria-label="Email" type="email" required placeholder="Email" autoComplete="email" className="input" />
        <input name="password" aria-label="Password" type="password" required minLength={8} placeholder="Password (8+ characters)" autoComplete={mode === "in" ? "current-password" : "new-password"} className="input" />
        {mode === "up" && <p className="text-xs text-mute">Weight is used only to estimate calories. You can change it any time.</p>}
        {err && <p role="alert" className="text-sm text-red">{err}</p>}
        <button className="btn-primary w-full !py-3.5" disabled={busy}>{busy ? "…" : mode === "in" ? "Sign in" : "Create account"}</button>
      </form>
      <button className="mt-5 w-full text-sm text-mute hover:text-fg" onClick={() => { setMode(mode === "in" ? "up" : "in"); setErr(null); }}>
        {mode === "in" ? <>New here? <span className="font-semibold text-lime">Create a free account</span></> : <>Already have an account? <span className="font-semibold text-lime">Sign in</span></>}
      </button>
      <p className="mt-6 text-center text-xs text-mute">Or <Link href="/games" className="underline">play 2 rounds as a guest</Link></p>
    </div>
  );
}
