"use client";
import type { GameModule } from "@/lib/engine/types";

export const LOADERS: Record<string, () => Promise<{ default: GameModule }>> = {
  "fruit-chop": () => import("./fruit-chop"),
  "bubble-pop": () => import("./bubble-pop"),
  "star-jacks": () => import("./star-jacks"),
  "wall-dodge": () => import("./wall-dodge"),
  "pose-match": () => import("./pose-match"),
};
