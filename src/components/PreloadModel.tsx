"use client";
import { useEffect } from "react";
import { preloadPose } from "@/lib/vision/loader";
import { settings } from "@/lib/local";

/** Warms the pose model during idle time while the player reads the game page. */
export function PreloadModel() {
  useEffect(() => preloadPose(settings.get().poseModel), []);
  return null;
}
