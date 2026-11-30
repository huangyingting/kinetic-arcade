import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fail } from "@/lib/server/http";

const DAY = 864e5;

/**
 * Dashboard data: recent rounds, a 14-day activity series, streak, personal bests and AI reports.
 * `?tz=` is the browser's getTimezoneOffset() so "today" and day buckets follow the player's local day.
 */
export async function GET(req: Request) {
  const tz = Math.max(-840, Math.min(840, Number(new URL(req.url).searchParams.get("tz")) || 0)) * 60_000;
  const dayKey = (d: Date) => new Date(d.getTime() - tz).toISOString().slice(0, 10);
  const session = await getSession();
  if (!session) return fail(401, "UNAUTHORIZED");
  const uid = session.user.id;
  const all = await db.select().from(schema.round).where(eq(schema.round.userId, uid)).orderBy(desc(schema.round.createdAt)).limit(1000);
  const reports = await db.select().from(schema.report).where(eq(schema.report.userId, uid)).orderBy(desc(schema.report.createdAt)).limit(5);

  // Local midnight expressed as a UTC instant.
  const today = new Date(Date.now() - tz); today.setUTCHours(0, 0, 0, 0); today.setTime(today.getTime() + tz);
  const days = Array.from({ length: 14 }, (_, i) => ({ date: dayKey(new Date(today.getTime() - (13 - i) * DAY)), minutes: 0, kcal: 0, rounds: 0 }));
  const byDay = new Map(days.map((d) => [d.date, d]));
  const active = new Set<string>();
  const bests: Record<string, { score: number; diff: string; at: string }> = {};
  let secs = 0, kcal = 0;
  for (const r of all) {
    const k = dayKey(r.createdAt);
    active.add(k); secs += r.secs; kcal += r.kcal;
    const d = byDay.get(k);
    if (d) { d.minutes += r.secs / 60; d.kcal += r.kcal; d.rounds++; }
    if (!bests[r.gameId] || r.score > bests[r.gameId].score) bests[r.gameId] = { score: r.score, diff: r.diff, at: r.createdAt.toISOString() };
  }
  days.forEach((d) => (d.minutes = Math.round(d.minutes * 10) / 10));
  // Streak: consecutive active days ending today (or yesterday, so it survives until you play today).
  let streak = 0;
  for (let t = active.has(dayKey(today)) ? today.getTime() : today.getTime() - DAY; active.has(dayKey(new Date(t))); t -= DAY) streak++;

  return NextResponse.json({
    totals: { rounds: all.length, minutes: Math.round(secs / 60), kcal, streak, activeDays: active.size },
    days,
    bests,
    rounds: all.slice(0, 20),
    reports,
    weightKg: (session.user as { weightKg?: number }).weightKg ?? 70,
  });
}
