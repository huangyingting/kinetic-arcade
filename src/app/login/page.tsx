import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="mx-auto max-w-md px-5 py-12">
      <Suspense fallback={<div className="card h-96" />}><LoginForm /></Suspense>
    </main>
  );
}
