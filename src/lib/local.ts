"use client";
// Device-local state. Like the original, kids' data (nicknames, bests, the
// free-trial counter) lives in localStorage; nothing here leaves the device.
import { useSyncExternalStore } from "react";
import type { PoseModel } from "@/lib/vision/loader";

function store<T>(key: string, initial: T) {
  const listeners = new Set<() => void>();
  let cache: T | undefined;
  const read = (): T => {
    if (cache !== undefined) return cache;
    try { cache = { ...initial, ...JSON.parse(localStorage.getItem(key) ?? "null") }; } catch { cache = initial; }
    return cache!;
  };
  return {
    get: read,
    set(patch: Partial<T> | ((v: T) => T)) {
      const next = typeof patch === "function" ? patch(read()) : { ...read(), ...patch };
      cache = next;
      localStorage.setItem(key, JSON.stringify(next));
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) { listeners.add(l); return () => void listeners.delete(l); },
    initial,
  };
}

export interface Settings { poseModel: PoseModel; sfx: boolean; voice: boolean; skeleton: boolean; nickname: string }
export const settings = store<Settings>("motion:settings", { poseModel: "full", sfx: true, voice: true, skeleton: true, nickname: "" });

export interface Progress { best: Record<string, number>; stars: Record<string, number>; rounds: number }
export const progress = store<Progress>("motion:progress", { best: {}, stars: {}, rounds: 0 });

/** Rounds played without an account (the original allows two). */
export const TRIAL_ROUNDS = 2;
export const trial = store<{ used: number }>("motion:trial", { used: 0 });

export function useStore<T>(s: { get(): T; subscribe(l: () => void): () => void; initial: T }): T {
  return useSyncExternalStore(s.subscribe, s.get, () => s.initial);
}
