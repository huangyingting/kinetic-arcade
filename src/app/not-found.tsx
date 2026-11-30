import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid max-w-xl place-items-center px-5 py-28 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 font-display text-4xl font-bold">Out of bounds.</h1>
      <p className="mt-3 text-mute">That page doesn&apos;t exist. The games do, though.</p>
      <Link href="/games" className="btn-primary mt-8">Browse games</Link>
    </main>
  );
}
