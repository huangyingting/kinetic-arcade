import { NextResponse } from "next/server";
import { and, desc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { GAMES } from "@/games/catalog";
import { aiEnabled, complete } from "@/lib/server/ai";
import { fail } from "@/lib/server/http";

const SYSTEM = `You are a direct, upbeat personal trainer reviewing an adult's last two weeks of webcam workout games.
Use only the statistics given; never invent numbers. Give no medical advice. Write 3 short Markdown sections:
"Wins" (what improved or stood out), "Balance check" (which of cardio / strength / reflex / mobility is under-trained),
"Next week" (a concrete plan: 2–3 specific games, difficulty and how many rounds, from the list provided). Under 200 words.`;

/** "AI coach": summarises the last 14 days of rounds. Only aggregate stats are sent to the model. */
export async function POST() {
  const session = await getSession();
  if (!session) return fail(401, "UNAUTHORIZED");
  if (!aiEnabled()) return fail(503, "AI_OFF");
  // Each review is a paid model call: at most one per user every 10 minutes.
  const [lastReport] = await db.select({ at: schema.report.createdAt }).from(schema.report)
    .where(eq(schema.report.userId, session.user.id)).orderBy(desc(schema.report.createdAt)).limit(1);
  if (lastReport && Date.now() - lastReport.at.getTime() < 10 * 60_000) return fail(429, "REPORT_COOLDOWN");

  const since = new Date(Date.now() - 14 * 864e5);
  const rounds = await db.select().from(schema.round)
    .where(and(eq(schema.round.userId, session.user.id), gte(schema.round.createdAt, since)));
  if (rounds.length < 3) return fail(400, "REPORT_TOO_FEW");

  const byGame = new Map<string, { rounds: number; stars: number; best: number; first: number; last: number; secs: number; kcal: number; diffs: Set<string> }>();
  for (const r of [...rounds].sort((a, b) => +a.createdAt - +b.createdAt)) {
    const g = byGame.get(r.gameId) ?? { rounds: 0, stars: 0, best: 0, first: r.score, last: 0, secs: 0, kcal: 0, diffs: new Set() };
    g.rounds++; g.stars += r.stars; g.best = Math.max(g.best, r.score); g.last = r.score; g.secs += r.secs; g.kcal += r.kcal; g.diffs.add(r.diff);
    byGame.set(r.gameId, g);
  }
  const lines = [...byGame].map(([id, g]) => {
    const m = GAMES.find((x) => x.id === id);
    return `- ${m?.name ?? id} [${m?.tags.join("/")}; trains ${m?.trains.join(", ")}]: ${g.rounds} rounds (${[...g.diffs].join("/")}), first ${g.first} → latest ${g.last}, best ${g.best} ${m?.unit}, ${g.stars} stars, ${Math.round(g.secs / 60)} min, ~${g.kcal} kcal`;
  });
  const days = new Set(rounds.map((r) => r.createdAt.toISOString().slice(0, 10))).size;
  const kcal = rounds.reduce((a, r) => a + r.kcal, 0);
  const prompt = `Last 14 days: ${rounds.length} rounds on ${days} different days, ~${kcal} active kcal.\n${lines.join("\n")}\n\nAvailable games: ${GAMES.map((g) => `${g.name} (${g.tags.join("/")}: ${g.trains.join(", ")})`).join("; ")}`;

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
