import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { AuthButton } from "@/components/AuthButton";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MotionPark – Motion games for kids, played with a webcam", template: "%s · MotionPark" },
  description: "Webcam motion games for ages 3–18. Kids jump, wave and squat to play, right in the browser. Movement is recognised on-device; camera images never leave the computer.",
  applicationName: "MotionPark",
};

export const viewport: Viewport = { themeColor: "#f97316" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        <header className="sticky top-0 z-20 border-b border-ink/5 bg-paper/90 backdrop-blur">
          <nav className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3 font-bold">
            <Link href="/" className="text-xl font-black text-brand">🤸 MotionPark</Link>
            <Link href="/games" className="hover:text-brand">Games</Link>
            <Link href="/check" className="hover:text-brand">Device check</Link>
            <Link href="/leaderboard" className="hover:text-brand">Leaderboard</Link>
            <div className="ml-auto"><AuthButton /></div>
          </nav>
        </header>
        {children}
        <footer className="mx-auto mt-24 max-w-6xl px-5 py-10 text-sm text-ink/60">
          Camera images are processed on this device by MediaPipe Pose Landmarker and are never uploaded.
        </footer>
      </body>
    </html>
  );
}
