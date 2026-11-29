import type { Diff } from "@/games/catalog";
import type { Fx } from "./fx";

export interface Vec { x: number; y: number }
export interface Limb { pos: Vec; vel: Vec; r: number; ok: boolean }

/** Screen-space body built from smoothed landmarks. All units are canvas px. */
export interface Body {
  pts: Vec[];
  vis: number[];
  head: Limb;
  hands: [Limb, Limb]; // sorted left→right on screen
  feet: [Limb, Limb];
  knees: [Limb, Limb];
  elbows: [Limb, Limb];
  shoulderC: Vec;
  hipC: Vec;
  /** shoulder-centre → hip-centre distance; the natural size unit of a player. */
  torso: number;
  roll: number;
}

export type BodyEvent = "jump" | "squat" | "handsUp" | "jack";

export interface PlayerView {
  index: number;
  name: string;
  color: string;
  present: boolean;
  body: Body | null;
  /** Horizontal slice of the screen this player owns (split screen in 2P). */
  zone: { x0: number; x1: number };
  /** energy: smoothed whole-body speed in torso-lengths / s. */
  motion: { energy: number };
  /** Discrete events that fired this tick. */
  events: Set<BodyEvent>;
  /** Continuous posture: 0 = standing, >0 crouched, <0 airborne (torso units). */
  lift: number;
  score: number;
}

export interface Stage {
  g: CanvasRenderingContext2D;
  W: number;
  H: number;
  /** Scale for game objects (1 at 1080 px tall). */
  obj: number;
  /** Scale for HUD text. */
  ui: number;
  fx: Fx;
}

export type Sfx = "pop" | "slice" | "bomb" | "star" | "tick" | "go" | "win" | "miss" | "whoosh" | "hit" | "perfect" | "beat" | "rep" | "laser" | "chime";

export interface GameCtx {
  stage: Stage;
  players: PlayerView[];
  diff: Diff;
  dt: number;
  /** Seconds since play began (wall clock, excludes countdown). */
  clock: number;
  /** 0 → 1 through the round; games ramp difficulty with it. */
  heat: number;
  rng(seed: number): () => number;
  score(player: number, pts: number, at?: Vec, label?: string): void;
  stat(player: number, label: string, value: string | number): void;
  sfx(name: Sfx): void;
  say(text: string): void;
}

/** What the demo bot should do with its body to play well. */
export interface AiIntent {
  hand?: Vec | null;
  hands?: [Vec | null, Vec | null];
  jump?: boolean;
  squat?: boolean;
  /** Controlled squat depth 0..1 (overrides `squat`), for tempo-based games. */
  depth?: number;
  jack?: boolean;
  /** Step sideways, in torso lengths (− = screen-left). */
  shift?: number;
  /** Leg shape: wide stance or tree pose (one foot lifted to the knee). */
  feet?: "wide" | "tree";
  /** Drive this knee up (0 = screen-left, 1 = screen-right). */
  knee?: 0 | 1;
}

export interface GameInstance {
  update(ctx: GameCtx): void;
  draw(ctx: GameCtx): void;
  ai?(player: number, ctx: GameCtx): AiIntent;
  dispose?(): void;
}

export interface GameModule {
  backdrop: "camera" | "scene";
  create(ctx: GameCtx): GameInstance;
}
