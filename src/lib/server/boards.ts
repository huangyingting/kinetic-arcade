import "server-only";
import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import { EventEmitter } from "node:events";
import { db, schema } from "@/lib/db";
import { GAMES } from "@/games/catalog";

const { round, user } = schema;

export type Period = "week" | "all";
export type Kind = "family" | "class";
export type Metric = "stars" | "rounds" | "minutes";

/** Monday 00:00 UTC of the current week. */
export function weekStart(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
}

export interface BoardRow { userId: string; name: string; image: string | null; stars: number; rounds: number; minutes: number }

export async function leaderboard(kind: Kind, period: Period, metric: Metric = "stars", limit = 20): Promise<BoardRow[]> {
  const stars = sql<number>`coalesce(${sum(round.stars)}, 0)`.mapWith(Number);
  const rounds = count(round.id);
  const secs = sql<number>`coalesce(${sum(round.secs)}, 0)`.mapWith(Number);
  const order = metric === "rounds" ? rounds : metric === "minutes" ? secs : stars;
  const rows = await db
    .select({ userId: user.id, name: user.name, image: user.image, stars, rounds, secs })
    .from(round)
    .innerJoin(user, eq(user.id, round.userId))
    .where(and(eq(user.accountKind, kind), period === "week" ? gte(round.createdAt, weekStart()) : undefined))
    .groupBy(user.id)
    .orderBy(desc(order), desc(rounds))
    .limit(limit);
  return rows.map(({ secs, ...r }) => ({ ...r, minutes: Math.round(secs / 60) }));
}

export interface GameRankings {
  popular: string[]; // most distinct players
  easiest: string[]; // highest share of 3-star first tries
  hardest: string[]; // lowest share of players reaching 3 stars
  replay: string[]; // most rounds per player
  duo: string[]; // most two-player rounds
}

export async function gameRankings(): Promise<GameRankings> {
  const rows = await db
    .select({
      gameId: round.gameId,
      players: sql<number>`count(distinct ${round.userId})`.mapWith(Number),
      rounds: count(round.id),
      firstTry3: sql<number>`sum(case when ${round.firstTry} = 1 and ${round.stars} = 3 then 1 else 0 end)`.mapWith(Number),
      firstTries: sql<number>`sum(case when ${round.firstTry} = 1 then 1 else 0 end)`.mapWith(Number),
      got3: sql<number>`count(distinct case when ${round.stars} = 3 then ${round.userId} end)`.mapWith(Number),
      duo: sql<number>`sum(case when ${round.players} = 2 then 1 else 0 end)`.mapWith(Number),
    })
    .from(round)
    .groupBy(round.gameId);
  const known = rows.filter((r) => GAMES.some((g) => g.id === r.gameId));
  const top = (score: (r: (typeof known)[number]) => number, filter: (r: (typeof known)[number]) => boolean = () => true) =>
    known.filter(filter).sort((a, b) => score(b) - score(a)).slice(0, 3).map((r) => r.gameId);
  return {
    popular: top((r) => r.players),
    easiest: top((r) => r.firstTry3 / r.firstTries, (r) => r.firstTries > 0),
    hardest: top((r) => -r.got3 / r.players, (r) => r.players > 0),
    replay: top((r) => r.rounds / r.players, (r) => r.players > 0),
    duo: top((r) => r.duo, (r) => r.duo > 0),
  };
}

// In-process fan-out for the SSE stream. For multi-instance deployments swap
// this for Redis pub/sub or a Durable Object, which is what a Worker setup would use.
const g = globalThis as unknown as { __boardBus?: EventEmitter };
export const boardBus = (g.__boardBus ??= Object.assign(new EventEmitter(), {}).setMaxListeners(1000));

export function parseBoardQuery(q: URLSearchParams) {
  const kind: Kind = q.get("kind") === "class" ? "class" : "family";
  const period: Period = q.get("period") === "all" ? "all" : "week";
  const m = q.get("metric");
  const metric: Metric = m === "rounds" || m === "minutes" ? m : "stars";
  const limit = Math.min(50, Math.max(1, Number(q.get("limit")) || 20));
  return { kind, period, metric, limit };
}
