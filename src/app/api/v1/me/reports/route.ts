import { NextResponse } from "next/server";
import { and, eq, gte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { GAMES } from "@/games/catalog";
import { aiEnabled, complete } from "@/lib/server/ai";
import { fail } from "@/lib/server/http";

const SYSTEM = `You are a warm, encouraging children's PE coach writing a short weekly activity report for a parent or teacher.
Use only the statistics given. Do not invent numbers. Never mention names. Write 3 short sections in Markdown:
"What went well", "Skills practised", "Try next" (suggest 1–2 games from the list provided). Under 220 words.`;

/** "AI growth report": summarises the last 14 days of rounds. Only aggregate stats are sent to the model. */
export async function POST() {
  const session = await getSession();
  if (!session) return fail(401, "UNAUTHORIZED");
  if (!aiEnabled()) return fail(503, "AI_OFF");

  const since = new Date(Date.now() - 14 * 864e5);
  const rounds = await db.select().from(schema.round)
    .where(and(eq(schema.round.userId, session.user.id), gte(schema.round.createdAt, since)));
  if (rounds.length < 3) return fail(400, "REPORT_TOO_FEW");

  const byGame = new Map<string, { rounds: number; stars: number; best: number; secs: number }>();
  for (const r of rounds) {
    const g = byGame.get(r.gameId) ?? { rounds: 0, stars: 0, best: 0, secs: 0 };
    g.rounds++; g.stars += r.stars; g.best = Math.max(g.best, r.score); g.secs += r.secs;
    byGame.set(r.gameId, g);
  }
  const lines = [...byGame].map(([id, g]) => {
    const m = GAMES.find((x) => x.id === id);
    return `- ${m?.name ?? id} (practises: ${m?.practice.join(", ")}): ${g.rounds} rounds, ${g.stars} stars, best ${g.best} ${m?.unit}, ${Math.round(g.secs / 60)} min`;
  });
  const days = new Set(rounds.map((r) => r.createdAt.toISOString().slice(0, 10))).size;
  const prompt = `Last 14 days: ${rounds.length} rounds on ${days} different days.\n${lines.join("\n")}\n\nAvailable games: ${GAMES.map((g) => `${g.name} (${g.practice.join(", ")})`).join("; ")}`;

  let body: string;
  try {
    body = await complete(SYSTEM, prompt, AbortSignal.timeout(45_000));
  } catch (e) {
    console.error("[report]", e);
    return fail(502, "REPORT_FAILED");
  }
  const row = { id: crypto.randomUUID(), userId: session.user.id, body, createdAt: new Date() };
  await db.insert(schema.report).values(row);
  return NextResponse.json(row);
}
