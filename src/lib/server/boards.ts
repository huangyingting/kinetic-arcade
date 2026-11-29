import "server-only";
import { and, count, desc, eq, gte, max, sql, sum } from "drizzle-orm";
import { EventEmitter } from "node:events";
import { db, schema } from "@/lib/db";
import { GAMES, getGame } from "@/games/catalog";

const { round, user } = schema;

export type Period = "week" | "all";
export type Metric = "kcal" | "minutes" | "stars" | "rounds";

/** Monday 00:00 UTC of the current week. */
export function weekStart(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
}

export interface BoardRow { userId: string; name: string; image: string | null; value: number; rounds: number }

const since = (period: Period) => (period === "week" ? gte(round.createdAt, weekStart()) : undefined);

/** Global board: everyone's activity totals. */
export async function leaderboard(period: Period, metric: Metric = "kcal", limit = 20): Promise<BoardRow[]> {
  const col = metric === "kcal" ? round.kcal : metric === "minutes" ? round.secs : round.stars;
  const total = sql<number>`coalesce(${sum(col)}, 0)`.mapWith(Number);
  const rounds = count(round.id);
  const rows = await db
    .select({ userId: user.id, name: user.name, image: user.image, total, rounds })
    .from(round)
    .innerJoin(user, eq(user.id, round.userId))
    .where(since(period))
    .groupBy(user.id)
    .orderBy(desc(metric === "rounds" ? rounds : total), desc(rounds))
    .limit(limit);
  return rows.map(({ total, ...r }) => ({ ...r, value: metric === "rounds" ? r.rounds : metric === "minutes" ? Math.round(total / 60) : total }));
}

/** Per-game board: each player's best single-round score. */
export async function gameBoard(gameId: string, period: Period, limit = 20): Promise<BoardRow[]> {
  const best = max(round.score).mapWith(Number);
  const rounds = count(round.id);
  return db
    .select({ userId: user.id, name: user.name, image: user.image, value: best, rounds })
    .from(round)
    .innerJoin(user, eq(user.id, round.userId))
    .where(and(eq(round.gameId, gameId), since(period)))
    .groupBy(user.id)
    .orderBy(desc(best))
    .limit(limit);
}

export interface GameRankings { popular: string[]; hardest: string[]; replay: string[]; burn: string[]; duo: string[] }

export async function gameRankings(): Promise<GameRankings> {
  const rows = await db
    .select({
      gameId: round.gameId,
      players: sql<number>`count(distinct ${round.userId})`.mapWith(Number),
      rounds: count(round.id),
      got3: sql<number>`count(distinct case when ${round.stars} = 3 then ${round.userId} end)`.mapWith(Number),
      kcal: sql<number>`coalesce(sum(${round.kcal}), 0)`.mapWith(Number),
      duo: sql<number>`sum(case when ${round.players} = 2 then 1 else 0 end)`.mapWith(Number),
    })
    .from(round)
    .groupBy(round.gameId);
  const known = rows.filter((r) => GAMES.some((g) => g.id === r.gameId));
  type R = (typeof known)[number];
  const top = (score: (r: R) => number, filter: (r: R) => boolean = () => true) =>
    known.filter(filter).sort((a, b) => score(b) - score(a)).slice(0, 3).map((r) => r.gameId);
  return {
    popular: top((r) => r.players),
    hardest: top((r) => -r.got3 / r.players, (r) => r.players > 0),
    replay: top((r) => r.rounds / r.players, (r) => r.players > 0),
    burn: top((r) => r.kcal / r.rounds, (r) => r.rounds > 0),
    duo: top((r) => r.duo, (r) => r.duo > 0),
  };
}

// In-process fan-out for the SSE stream. For multi-instance deployments swap
// this for Redis pub/sub (or a Durable Object on Workers).
const g = globalThis as unknown as { __boardBus?: EventEmitter };
export const boardBus = (g.__boardBus ??= new EventEmitter().setMaxListeners(1000));
export interface RoundEvent { gameId: string }

export function parseBoardQuery(q: URLSearchParams) {
  const period: Period = q.get("period") === "all" ? "all" : "week";
  const m = q.get("metric");
  const metric: Metric = m === "minutes" || m === "stars" || m === "rounds" ? m : "kcal";
  const game = getGame(q.get("game") ?? "")?.id ?? null;
  const limit = Math.min(50, Math.max(1, Number(q.get("limit")) || 20));
  return { period, metric, game, limit };
}

export function loadBoard(q: ReturnType<typeof parseBoardQuery>) {
  return q.game ? gameBoard(q.game, q.period, q.limit) : leaderboard(q.period, q.metric, q.limit);
}
