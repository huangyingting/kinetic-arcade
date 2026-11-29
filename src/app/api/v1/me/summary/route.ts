import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fail } from "@/lib/server/http";

export async function GET() {
  const session = await getSession();
  if (!session) return fail(401, "UNAUTHORIZED");
  const rounds = await db.select().from(schema.round).where(eq(schema.round.userId, session.user.id))
    .orderBy(desc(schema.round.createdAt)).limit(50);
  const reports = await db.select().from(schema.report).where(eq(schema.report.userId, session.user.id))
    .orderBy(desc(schema.report.createdAt)).limit(5);
  return NextResponse.json({ rounds, reports });
}
