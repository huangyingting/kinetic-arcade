import { NextResponse, type NextRequest } from "next/server";
import { loadBoard, parseBoardQuery } from "@/lib/server/boards";

export async function GET(req: NextRequest) {
  const q = parseBoardQuery(req.nextUrl.searchParams);
  const rows = await loadBoard(q);
  return NextResponse.json({ ...q, rows }, { headers: { "cache-control": "no-store" } });
}
