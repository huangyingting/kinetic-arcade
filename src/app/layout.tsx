import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { AuthButton } from "@/components/AuthButton";
import { Logo } from "@/components/Logo";
import { MobileNav, NavLinks } from "@/components/NavLinks";
import { STATIC } from "@/lib/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", display: "swap" });

export const metadata: Metadata = {
  title: { default: "KINETIC: the webcam workout arcade", template: "%s · KINETIC" },
  description: "Boxing, reflex drills, laser runs, squats, yoga and HIIT, played with your body and a webcam. Motion tracking runs on your device; video never leaves it.",
  applicationName: "KINETIC",
};

export const viewport: Viewport = { themeColor: "#05060d", colorScheme: "dark" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${grotesk.variable}`}>
      <body className="min-h-dvh font-sans antialiased">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/70 backdrop-blur-xl">
          <nav className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-5">
            <Logo />
            <NavLinks />
            <div className="ml-auto"><AuthButton /></div>
          </nav>
          <MobileNav />
        </header>
        {children}
        <footer className="mt-32 border-t border-line">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-6 px-5 py-10 text-sm text-mute">
            <Logo />
            <p className="max-w-xl">Pose tracking runs in your browser with MediaPipe Pose Landmarker. Camera video is never uploaded; {STATIC ? "round results stay in this browser." : "only round results are saved to your account."}</p>
            <p className="ml-auto">Calorie figures are MET-based estimates, not medical measurements.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
