"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const router = useRouter(), next = useSearchParams().get("next") ?? "/account";
  const [mode, setMode] = useState<"in" | "up">("in");
  const [kind, setKind] = useState<"family" | "class">("family");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(fd: FormData) {
    setBusy(true); setErr(null);
    const email = String(fd.get("email")), password = String(fd.get("password"));
    const res = mode === "in"
      ? await authClient.signIn.email({ email, password })
      : await authClient.signUp.email({ email, password, name: String(fd.get("name") || email.split("@")[0]), accountKind: kind });
    setBusy(false);
    if (res.error) return setErr(res.error.message ?? "Something went wrong");
    router.push(next.startsWith("/") ? next : "/account");
    router.refresh();
  }

  const input = "w-full rounded-xl bg-paper px-4 py-3 ring-1 ring-ink/10 focus:outline-none focus:ring-2 focus:ring-brand";
  return (
    <div className="card">
      <h1 className="text-3xl font-black">{mode === "in" ? "Welcome back" : "Create a grown-up account"}</h1>
      <p className="mt-1 text-sm text-ink/60">Kids never sign up. They play under a nickname that stays on this device.</p>
      <form action={submit} className="mt-6 space-y-3">
        {mode === "up" && (
          <>
            <input name="name" placeholder="Nickname shown on leaderboards" className={input} maxLength={24} />
            <div className="flex gap-2">
              {(["family", "class"] as const).map((k) => (
                <button type="button" key={k} onClick={() => setKind(k)} className={`flex-1 rounded-xl py-2 font-bold ring-1 ${kind === k ? "bg-ink text-white ring-ink" : "ring-ink/10"}`}>
                  {k === "family" ? "🏠 Family" : "🏫 Teacher / class"}
                </button>
              ))}
            </div>
          </>
        )}
        <input name="email" type="email" required placeholder="Email" autoComplete="email" className={input} />
        <input name="password" type="password" required minLength={8} placeholder="Password (8+ characters)" autoComplete={mode === "in" ? "current-password" : "new-password"} className={input} />
        {err && <p className="text-sm font-bold text-red-600">{err}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "…" : mode === "in" ? "Sign in" : "Sign up"}</button>
      </form>
      <button className="mt-4 w-full text-sm font-bold text-brand" onClick={() => { setMode(mode === "in" ? "up" : "in"); setErr(null); }}>
        {mode === "in" ? "No account yet? Sign up free" : "Already have an account? Sign in"}
      </button>
    </div>
  );
}
