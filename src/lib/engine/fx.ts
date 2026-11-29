import { font } from "./draw";
import type { Vec } from "./types";

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; shape: "dot" | "star" }
interface Floater { x: number; y: number; text: string; color: string; size: number; life: number }
interface Ring { x: number; y: number; r: number; color: string; life: number; width: number }

export class Fx {
  private ps: Particle[] = [];
  private fl: Floater[] = [];
  private rings: Ring[] = [];

  burst(x: number, y: number, o: { count?: number; speed?: number; size?: number; color?: string | string[]; shape?: "dot" | "star"; gravity?: boolean } = {}) {
    const n = o.count ?? 12, sp = o.speed ?? 300, colors = Array.isArray(o.color) ? o.color : [o.color ?? "#fff"];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = sp * (0.4 + Math.random() * 0.6);
      const life = 0.5 + Math.random() * 0.5;
      this.ps.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.gravity ? sp * 0.3 : 0), life, max: life,
        size: (o.size ?? 8) * (0.6 + Math.random() * 0.6), color: colors[i % colors.length], shape: o.shape ?? "dot" });
    }
  }
  text(text: string, x: number, y: number, color = "#fff", size = 40) { this.fl.push({ x, y, text, color, size, life: 1 }); }
  ring(x: number, y: number, r: number, color: string, width = 6) { this.rings.push({ x, y, r, color, life: 1, width }); }
  at(p: Vec) { return p; }

  update(dt: number, gravity: number) {
    for (const p of this.ps) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += gravity * dt; p.vx *= 0.985; }
    this.ps = this.ps.filter((p) => p.life > 0);
    for (const f of this.fl) { f.life -= dt * 0.9; f.y -= 60 * dt; }
    this.fl = this.fl.filter((f) => f.life > 0);
    for (const r of this.rings) r.life -= dt * 2.2;
    this.rings = this.rings.filter((r) => r.life > 0);
  }

  draw(g: CanvasRenderingContext2D) {
    for (const r of this.rings) {
      g.globalAlpha = r.life; g.strokeStyle = r.color; g.lineWidth = r.width;
      g.beginPath(); g.arc(r.x, r.y, r.r * (1.6 - r.life * 0.6), 0, Math.PI * 2); g.stroke();
    }
    for (const p of this.ps) {
      g.globalAlpha = Math.max(0, p.life / p.max); g.fillStyle = p.color;
      if (p.shape === "star") drawStar(g, p.x, p.y, p.size, p.size * 0.45, 5);
      else { g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill(); }
    }
    g.textAlign = "center"; g.textBaseline = "middle";
    for (const f of this.fl) {
      g.globalAlpha = Math.min(1, f.life * 2);
      g.font = font(800, f.size);
      g.lineJoin = "round"; g.lineWidth = f.size / 5; g.strokeStyle = "rgba(4,6,14,.75)"; g.strokeText(f.text, f.x, f.y);
      g.fillStyle = f.color; g.fillText(f.text, f.x, f.y);
    }
    g.globalAlpha = 1;
  }
}

export function drawStar(g: CanvasRenderingContext2D, x: number, y: number, R: number, r: number, n: number, fill = true) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n - Math.PI / 2, rad = i % 2 ? r : R;
    g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  g.closePath();
  if (fill) g.fill(); else g.stroke();
}
