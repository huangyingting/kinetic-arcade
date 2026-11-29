import { NextResponse, connection } from "next/server";
import { gameRankings } from "@/lib/server/boards";

export async function GET() {
  await connection(); // live data: keep this out of the build-time prerender
  return NextResponse.json(await gameRankings(), { headers: { "cache-control": "public, max-age=60" } });
}
