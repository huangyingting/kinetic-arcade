// Game metadata. Server-safe (no DOM): used by static pages, the API (to
// compute stars and calories authoritatively) and the client runtime.

export type Diff = "easy" | "medium" | "hard";
export type Tag = "cardio" | "strength" | "reflex" | "agility" | "mobility" | "versus";
export type Framing = "full" | "upper";
export type Icon = "boxing" | "grid" | "laser" | "squat" | "lotus" | "bolt";

export interface GameMeta {
  id: string;
  name: string;
  /** One-line hook for cards. */
  short: string;
  /** Paragraph for the detail page. */
  blurb: string;
  steps: string[];
  /** What it trains. */
  trains: string[];
  /** Stats the results screen highlights. */
  metrics: string[];
  tags: Tag[];
  intensity: 1 | 2 | 3;
  /** Metabolic equivalent of the activity (Compendium of Physical Activities ballpark). */
  met: number;
  /** "full" = head to toe in frame; "upper" = waist up is enough. */
  framing: Framing;
  duo: "versus" | null;
  duration: number;
  /** Score thresholds for 1/2/3 stars per difficulty. */
  stars: Record<Diff, [number, number, number]>;
  unit: string;
  /** Two-stop accent gradient. */
  accent: [string, string];
  icon: Icon;
}

export const GAMES: GameMeta[] = [
  {
    id: "shadow-boxer",
    name: "Shadow Boxer",
    short: "Strike neon pads on the beat. Guard up when the warning flashes.",
    blurb: "A rhythm boxing workout. Pads pulse in on a beat that speeds up through the round; hit them fast and on time for Perfects and a combo multiplier. When a red strike warning flashes, bring both fists up to your face to guard.",
    steps: ["Stand side-on, fists up by your chin", "Punch through each pad as its ring closes", "Red warning: guard your face with both fists"],
    trains: ["Cardio", "Shoulders & core", "Timing"],
    metrics: ["Accuracy", "Peak speed", "Best combo"],
    tags: ["cardio", "reflex", "versus"], intensity: 3, met: 7.8, framing: "upper", duo: "versus",
    duration: 60, stars: { easy: [700, 1500, 2400], medium: [1500, 3000, 4800], hard: [2000, 4000, 6500] },
    unit: "pts", accent: ["#ff3d9a", "#ff8a3d"], icon: "boxing",
  },
  {
    id: "reflex-grid",
    name: "Reflex Grid",
    short: "Eight nodes, one lights up. Slap it. We measure every millisecond.",
    blurb: "A reaction-time drill like the light pods pro athletes train with. Nodes around your body light up at random; tag the green ones as fast as you can and leave the red decoys alone. Your average and best reaction times are tracked over time.",
    steps: ["Stand centred, hands relaxed at chest height", "Tag a green node with either hand the instant it lights", "Red decoys cost points. Don't touch them"],
    trains: ["Reaction time", "Hand-eye coordination", "Shoulder mobility"],
    metrics: ["Avg reaction", "Best reaction", "Decoys hit"],
    tags: ["reflex", "versus"], intensity: 2, met: 4.0, framing: "upper", duo: "versus",
    duration: 45, stars: { easy: [1000, 1700, 2400], medium: [1200, 2000, 2800], hard: [1400, 2300, 3200] },
    unit: "pts", accent: ["#3df5ff", "#3d7bff"], icon: "grid",
  },
  {
    id: "laser-run",
    name: "Laser Run",
    short: "Laser gates race at you. Jump, duck and side-step to survive.",
    blurb: "An endless-runner made of your own body. Low beams: jump. High beams: drop into a squat. Walls with a gap: step left or right into it. Clear gates in a row to build your multiplier as the run gets faster.",
    steps: ["Stand in the middle of your space, 2–3 m from the camera", "Low beam: jump. High beam: duck down. Wall: step into the gap", "Clear gates in a row to stack the multiplier"],
    trains: ["Agility", "Legs & glutes", "Decision speed"],
    metrics: ["Gates cleared", "Best streak", "Distance"],
    tags: ["agility", "cardio", "versus"], intensity: 3, met: 7.0, framing: "full", duo: "versus",
    duration: 60, stars: { easy: [200, 360, 520], medium: [250, 420, 580], hard: [280, 470, 640] },
    unit: "pts", accent: ["#c6ff3d", "#3df5a0"], icon: "laser",
  },
  {
    id: "squat-forge",
    name: "Squat Forge",
    short: "A rep coach that checks depth and tempo on every squat.",
    blurb: "Follow the tempo pacer: two seconds down, one second up. Every rep is graded on depth and control; shallow or rushed reps don't count. Hard mode wants hips below knees.",
    steps: ["Feet shoulder-width apart, whole body in view", "Follow the pacer ring down, then drive up", "Hit the depth line for a Perfect rep"],
    trains: ["Quads & glutes", "Form & control", "Muscular endurance"],
    metrics: ["Reps", "Perfect reps", "Avg depth"],
    tags: ["strength"], intensity: 2, met: 5.0, framing: "full", duo: null,
    duration: 60, stars: { easy: [25, 45, 65], medium: [30, 55, 80], hard: [35, 65, 90] },
    unit: "pts", accent: ["#ffb23d", "#ff5f3d"], icon: "squat",
  },
  {
    id: "zen-flow",
    name: "Zen Flow",
    short: "Flow through yoga-inspired holds. Stillness scores.",
    blurb: "A calm balance and mobility sequence: Mountain, Warrior, Tree, Goddess, Star and Chair. Match the ghost outline, then stay still. Points tick up while you hold and grow with steadiness. A breathing ring keeps the pace.",
    steps: ["Whole body in view, barefoot is best", "Match the ghost pose shown on screen", "Hold steady and breathe with the ring"],
    trains: ["Balance", "Flexibility", "Focus"],
    metrics: ["Poses held", "Steadiness", "Longest hold"],
    tags: ["mobility"], intensity: 1, met: 2.8, framing: "full", duo: null,
    duration: 72, stars: { easy: [170, 300, 430], medium: [200, 340, 480], hard: [230, 380, 520] },
    unit: "pts", accent: ["#8b5cff", "#d65cff"], icon: "lotus",
  },
  {
    id: "hiit-blitz",
    name: "HIIT Blitz",
    short: "Four stations, 18 seconds each. Every rep counts.",
    blurb: "A rapid interval circuit: jumping jacks, squats, high knees and overhead presses, with a short rest between stations. Reps are counted automatically and your score is weighted by how hard each move is.",
    steps: ["Whole body in view with room to move", "Do as many clean reps as you can at each station", "Use the rest to breathe and get ready for the next move"],
    trains: ["Cardio", "Full body", "Work capacity"],
    metrics: ["Total reps", "Best station", "Reps / min"],
    tags: ["cardio", "strength", "versus"], intensity: 3, met: 8.0, framing: "full", duo: "versus",
    duration: 87, stars: { easy: [50, 95, 140], medium: [70, 120, 170], hard: [90, 150, 210] },
    unit: "pts", accent: ["#ff4d4d", "#ffb23d"], icon: "bolt",
  },
];

export const getGame = (id: string) => GAMES.find((g) => g.id === id) ?? null;

export function starsFor(meta: GameMeta, diff: Diff, score: number): number {
  const t = meta.stars[diff];
  return score >= t[2] ? 3 : score >= t[1] ? 2 : score >= t[0] ? 1 : 0;
}

export const WEIGHT_MIN = 30, WEIGHT_MAX = 250;
export const clampWeight = (kg: number) => (Number.isFinite(kg) ? Math.min(WEIGHT_MAX, Math.max(WEIGHT_MIN, Math.round(kg))) : 70);

/** Active kcal = MET × body mass (kg) × hours. */
export function kcalFor(meta: GameMeta, secs: number, kg = 70) {
  return Math.round(meta.met * clampWeight(kg) * (secs / 3600));
}

/** Upper bound for a believable score (3× the hardest 3-star line); anything above is rejected. */
export const maxScore = (meta: GameMeta) => meta.stars.hard[2] * 3;

export const TAG_LABEL: Record<Tag, string> = {
  cardio: "Cardio", strength: "Strength", reflex: "Reflex", agility: "Agility", mobility: "Mobility", versus: "2-player",
};
export const INTENSITY = ["", "Low", "Medium", "High"] as const;
