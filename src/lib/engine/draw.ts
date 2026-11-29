"use client";
// Canvas drawing kit for the neon look. Fonts come from next/font CSS variables
// so the canvas HUD matches the page typography.
import { angle } from "./math";
import type { Body, Vec } from "./types";

let family: string | null = null;
function fam() {
  if (family) return family;
  const css = typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--font-grotesk").trim();
  family = `${css ? css + ", " : ""}ui-sans-serif, system-ui, sans-serif`;
  return family;
}
export const font = (weight: number, size: number) => `${weight} ${Math.round(size)}px ${fam()}`;

export const NEON = {
  lime: "#c6ff3d",
  cyan: "#3df5ff",
  pink: "#ff3d9a",
  violet: "#8b5cff",
  amber: "#ffb23d",
  red: "#ff4d4d",
  white: "#f5f7ff",
};

export function glow(g: CanvasRenderingContext2D, color: string, blur: number) {
  g.shadowColor = color; g.shadowBlur = blur;
}
export function noGlow(g: CanvasRenderingContext2D) { g.shadowBlur = 0; g.shadowColor = "transparent"; }

export function ring(g: CanvasRenderingContext2D, p: Vec, r: number, color: string, width: number, blur = 0, from = 0, to = Math.PI * 2) {
  g.save(); if (blur) glow(g, color, blur);
  g.strokeStyle = color; g.lineWidth = width; g.lineCap = "round";
  g.beginPath(); g.arc(p.x, p.y, Math.max(1, r), from, to); g.stroke(); g.restore();
}
export function disc(g: CanvasRenderingContext2D, p: Vec, r: number, color: string, blur = 0) {
  g.save(); if (blur) glow(g, color, blur);
  g.fillStyle = color; g.beginPath(); g.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2); g.fill(); g.restore();
}

/** Big outlined label used by games for cues ("JUMP", "Make a T"…). */
export function cue(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string = NEON.white, align: CanvasTextAlign = "center") {
  g.save(); g.font = font(800, size); g.textAlign = align; g.textBaseline = "middle";
  g.lineJoin = "round"; g.lineWidth = size / 5; g.strokeStyle = "rgba(4,6,14,.75)"; g.strokeText(text, x, y);
  glow(g, color, size / 3); g.fillStyle = color; g.fillText(text, x, y); g.restore();
}

/** Rounded progress bar. */
export function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, k: number, color: string) {
  g.save(); g.fillStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
  if (k > 0) { glow(g, color, h); g.fillStyle = color; g.beginPath(); g.roundRect(x, y, Math.max(h, w * Math.min(1, k)), h, h / 2); g.fill(); }
  g.restore();
}

/** Studio backdrop for demo mode and scene games: deep gradient + floor grid. */
export function studio(g: CanvasRenderingContext2D, W: number, H: number, tint = "#14103a", t = 0) {
  g.fillStyle = "#05060d"; g.fillRect(0, 0, W, H); // opaque base: the gradient below is translucent
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, "#05060d"); grd.addColorStop(0.62, tint); grd.addColorStop(1, "#05060d");
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  const hz = H * 0.62;
  g.save(); g.strokeStyle = "rgba(139,92,255,.28)"; g.lineWidth = 1.5;
  for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(W / 2 + i * W * 0.02, hz); g.lineTo(W / 2 + i * W * 0.16, H); g.stroke(); }
  const off = (t * 0.6) % 1;
  for (let i = 0; i < 9; i++) {
    const k = (i + off) / 9, yy = hz + (H - hz) * k * k;
    g.globalAlpha = 0.15 + 0.6 * k; g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke();
  }
  g.restore();
}

/** Knee bend angle in degrees (180 = straight) for screen-left (0) or screen-right (1) leg. */
export function kneeAngle(b: Body, side: 0 | 1) {
  const [lh, rh] = b.pts[23].x < b.pts[24].x ? [23, 24] : [24, 23];
  const hip = b.pts[side === 0 ? lh : rh];
  const knee = b.knees[side].pos, foot = b.feet[side].pos;
  return (angle(hip, knee, foot) * 180) / Math.PI;
}
