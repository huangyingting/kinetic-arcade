"use client";
import type { Sfx } from "./types";

let ac: AudioContext | null = null;
const ctx = () => (ac ??= new AudioContext());

function tone(freq: number, dur: number, type: OscillatorType = "sine", gain = 0.18, slide = 0, delay = 0) {
  const a = ctx(), t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur: number, gain = 0.25, hp = 800) {
  const a = ctx(), len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = "highpass"; f.frequency.value = hp; g.gain.value = gain;
  s.connect(f).connect(g).connect(a.destination); s.start();
}

const SFX: Record<Sfx, () => void> = {
  pop: () => tone(520 + Math.random() * 200, 0.12, "sine", 0.22, 2.2),
  slice: () => { noise(0.12, 0.2, 2500); tone(900, 0.08, "triangle", 0.08, 0.5); },
  bomb: () => { noise(0.5, 0.4, 100); tone(90, 0.5, "sawtooth", 0.2, 0.3); },
  star: () => [880, 1175, 1568].forEach((f, i) => tone(f, 0.18, "triangle", 0.12, 1, i * 0.06)),
  tick: () => tone(660, 0.1, "square", 0.08),
  go: () => tone(990, 0.35, "square", 0.1),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, "triangle", 0.14, 1, i * 0.12)),
  miss: () => tone(200, 0.25, "sawtooth", 0.1, 0.6),
  whoosh: () => noise(0.25, 0.12, 400),
  hit: () => { noise(0.08, 0.35, 1200); tone(140, 0.12, "sine", 0.3, 0.5); },
  perfect: () => { noise(0.08, 0.3, 1500); tone(180, 0.12, "sine", 0.3, 0.5); tone(1320, 0.16, "triangle", 0.1, 1.2, 0.03); },
  beat: () => tone(70, 0.09, "sine", 0.22, 0.6),
  rep: () => [660, 990].forEach((f, i) => tone(f, 0.12, "triangle", 0.1, 1, i * 0.05)),
  laser: () => tone(1400, 0.18, "sawtooth", 0.05, 0.25),
  chime: () => [528, 792].forEach((f, i) => tone(f, 0.9, "sine", 0.08, 1, i * 0.15)),
};

export const audio = {
  enabled: true,
  voice: true,
  play(name: Sfx) { if (this.enabled) try { SFX[name](); } catch {} },
  unlock() { try { void ctx().resume(); } catch {} },
  say(text: string) {
    if (!this.voice || typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05; u.pitch = 1; u.lang = "en-US";
    speechSynthesis.speak(u);
  },
};
