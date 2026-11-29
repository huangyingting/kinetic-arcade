"use client";
import type { GameModule } from "@/lib/engine/types";

export const LOADERS: Record<string, () => Promise<{ default: GameModule }>> = {
  "shadow-boxer": () => import("./shadow-boxer"),
  "reflex-grid": () => import("./reflex-grid"),
  "laser-run": () => import("./laser-run"),
  "squat-forge": () => import("./squat-forge"),
  "zen-flow": () => import("./zen-flow"),
  "hiit-blitz": () => import("./hiit-blitz"),
};
