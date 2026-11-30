import { NextResponse } from "next/server";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getGame, kcalFor, maxScore, starsFor } from "@/games/catalog";
import { boardBus, type RoundEvent } from "@/lib/server/boards";
import { fail } from "@/lib/server/http";

const Body = z.object({
  gameId: z.string().max(40),
  diff: z.enum(["easy", "medium", "hard"]),
  players: z.number().int().min(1).max(2),
  score: z.number().int().min(0).max(100_000),
  secs: z.number().int().min(1).max(600),
});

/** Records one finished round. Stars and kcal are computed server-side from the catalog. */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return fail(401, "UNAUTHORIZED");
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "INVALID_BODY");
  const b = parsed.data;
  const meta = getGame(b.gameId);
  if (!meta) return fail(404, "GAME_NOT_FOUND");
  if (b.secs > meta.duration + 5) return fail(400, "INVALID_DURATION");
  if (b.score > maxScore(meta)) return fail(400, "INVALID_SCORE");

  // Rounds can't overlap: the previous one must have ended before this one started.
  const [last] = await db.select({ at: schema.round.createdAt }).from(schema.round)
    .where(eq(schema.round.userId, session.user.id)).orderBy(desc(schema.round.createdAt)).limit(1);
  if (last && Date.now() - last.at.getTime() < b.secs * 900) return fail(429, "TOO_FAST");

  const prior = await db.select({ id: schema.round.id }).from(schema.round)
    .where(and(eq(schema.round.userId, session.user.id), eq(schema.round.gameId, b.gameId))).limit(1);
  const stars = starsFor(meta, b.diff, b.score);
  const kcal = kcalFor(meta, b.secs, (session.user as { weightKg?: number }).weightKg ?? 70);
  const row = {
    id: crypto.randomUUID(), userId: session.user.id, gameId: b.gameId, diff: b.diff, players: b.players,
    score: b.score, stars, secs: b.secs, kcal, firstTry: prior.length === 0, createdAt: new Date(),
  };
  await db.insert(schema.round).values(row);
  boardBus.emit("round", { gameId: b.gameId } satisfies RoundEvent);
  return NextResponse.json({ id: row.id, stars, kcal, firstTry: row.firstTry });
}
