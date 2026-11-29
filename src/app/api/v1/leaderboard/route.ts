import { NextResponse, type NextRequest } from "next/server";
import { leaderboard, parseBoardQuery } from "@/lib/server/boards";

export async function GET(req: NextRequest) {
  const { kind, period, metric, limit } = parseBoardQuery(req.nextUrl.searchParams);
  const rows = await leaderboard(kind, period, metric, limit);
  return NextResponse.json({ kind, period, metric, rows }, { headers: { "cache-control": "no-store" } });
}
