"use client";
// Device-local state: settings, personal bests and the free-trial counter live
// in localStorage, so guests get a full experience without an account.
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

export interface Settings { poseModel: PoseModel; sfx: boolean; voice: boolean; skeleton: boolean; weightKg: number }
export const settings = store<Settings>("kinetic:settings", { poseModel: "full", sfx: true, voice: true, skeleton: true, weightKg: 70 });

export interface Progress { best: Record<string, number>; stars: Record<string, number>; rounds: number }
export const progress = store<Progress>("kinetic:progress", { best: {}, stars: {}, rounds: 0 });

/** Rounds a guest can play before being asked to sign up. */
export const TRIAL_ROUNDS = 2;
export const trial = store<{ used: number }>("kinetic:trial", { used: 0 });

export function useStore<T>(s: { get(): T; subscribe(l: () => void): () => void; initial: T }): T {
  return useSyncExternalStore(s.subscribe, s.get, () => s.initial);
}
