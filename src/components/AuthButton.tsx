"use client";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

export function AuthButton() {
  const { data, isPending } = authClient.useSession();
  if (isPending) return <span className="inline-block h-9 w-24" />;
  if (!data) return <Link href="/login" className="btn-ghost !py-2">Sign in</Link>;
  return (
    <Link href="/account" className="btn-ghost !py-2">
      {data.user.accountKind === "class" ? "🏫" : "🏠"} {data.user.name}
    </Link>
  );
}
