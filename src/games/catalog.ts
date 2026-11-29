// Game metadata. Server-safe (no DOM): used by static pages, the API (to
// compute stars authoritatively) and the client runtime (lazy `load`).

export type Diff = "easy" | "medium" | "hard";
export type Tag = "hands" | "legs" | "whole-body" | "fitness" | "rhythm" | "calm" | "versus";
export type Framing = "full" | "upper";

export interface GameMeta {
  id: string;
  name: string;
  short: string;
  steps: string[];
  practice: string[];
  age: number;
  ageMax: number;
  tags: Tag[];
  intensity: "Light" | "Moderate" | "High";
  /** "full" = needs head-to-toe in frame; "upper" = waist up is enough. */
  framing: Framing;
  duo: "versus" | "coop" | null;
  duration: number;
  /** Score thresholds for 1/2/3 stars per difficulty. */
  stars: Record<Diff, [number, number, number]>;
  unit: string;
  color: string;
  emoji: string;
}

export const GAMES: GameMeta[] = [
  {
    id: "fruit-chop",
    name: "Fruit Chop",
    short: "Swing your hands fast to chop flying fruit. Don't touch the bombs!",
    steps: ["Fruit is tossed up from below", "Swing a hand fast through it to chop", "Chop several in one swing for a combo; avoid the black bombs"],
    practice: ["Reaction speed", "Big arm swings", "Hand-eye coordination"],
    age: 5, ageMax: 14, tags: ["hands"], intensity: "Moderate", framing: "upper", duo: "versus",
    duration: 60, stars: { easy: [60, 140, 230], medium: [90, 200, 320], hard: [110, 240, 380] },
    unit: "pts", color: "#ef4444", emoji: "🍉",
  },
  {
    id: "bubble-pop",
    name: "Bubble Pop",
    short: "Reach out and pop the floating bubbles before they drift away.",
    steps: ["Bubbles float up across the screen", "Touch a bubble with either hand to pop it", "Golden bubbles are worth extra"],
    practice: ["Reaching", "Tracking moving things", "Calm focus"],
    age: 3, ageMax: 7, tags: ["hands", "calm"], intensity: "Light", framing: "upper", duo: "coop",
    duration: 45, stars: { easy: [10, 20, 30], medium: [15, 28, 40], hard: [20, 35, 50] },
    unit: "bubbles", color: "#38bdf8", emoji: "🫧",
  },
  {
    id: "star-jacks",
    name: "Star Jacks",
    short: "Do jumping jacks to light up the night sky, one star per jack.",
    steps: ["Start with arms down and feet together", "Jump: arms up over your head, feet apart", "Jump back. Each full jack lights a star"],
    practice: ["Endurance", "Coordination", "Heart rate"],
    age: 5, ageMax: 18, tags: ["whole-body", "fitness"], intensity: "High", framing: "full", duo: "versus",
    duration: 45, stars: { easy: [15, 25, 35], medium: [20, 32, 45], hard: [25, 40, 55] },
    unit: "jacks", color: "#a855f7", emoji: "⭐",
  },
  {
    id: "wall-dodge",
    name: "Wall Dodge",
    short: "Walls rush toward you. Jump over low ones, squat under high ones.",
    steps: ["A wall slides in from the side", "Low bar: jump! High bar: squat down!", "Clear walls in a row to build a streak"],
    practice: ["Squats", "Jumping", "Quick decisions"],
    age: 6, ageMax: 16, tags: ["legs", "whole-body", "fitness"], intensity: "High", framing: "full", duo: "versus",
    duration: 60, stars: { easy: [8, 14, 20], medium: [10, 17, 24], hard: [12, 20, 28] },
    unit: "walls", color: "#f59e0b", emoji: "🧱",
  },
  {
    id: "pose-match",
    name: "Pose Match",
    short: "Copy the shape on screen with your arms before time runs out.",
    steps: ["A target shape appears", "Move your arms to match it", "Hold it steady to score; faster matches score more"],
    practice: ["Body awareness", "Flexibility", "Balance"],
    age: 4, ageMax: 12, tags: ["whole-body", "calm"], intensity: "Light", framing: "upper", duo: "coop",
    duration: 60, stars: { easy: [40, 80, 120], medium: [60, 110, 160], hard: [80, 140, 200] },
    unit: "pts", color: "#10b981", emoji: "🧍",
  },
];


export const getGame = (id: string) => GAMES.find((g) => g.id === id) ?? null;

export function starsFor(meta: GameMeta, diff: Diff, score: number): number {
  const t = meta.stars[diff];
  return score >= t[2] ? 3 : score >= t[1] ? 2 : score >= t[0] ? 1 : 0;
}

export const TAG_LABEL: Record<Tag, string> = {
  hands: "Hands", legs: "Run & jump", "whole-body": "Whole body", fitness: "Fitness",
  rhythm: "Rhythm", calm: "Calm", versus: "Versus",
};
