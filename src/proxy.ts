import { NextResponse, type NextRequest } from "next/server";
import { GAMES } from "@/games/catalog";

const IDS = new Set(GAMES.map((g) => g.id));

/**
 * Unknown game ids would otherwise stream the static shell with a 200 before
 * notFound() runs. Rewriting to an unmatched path yields a real 404 status.
 */
export function proxy(req: NextRequest) {
  const id = req.nextUrl.pathname.split("/")[2];
  if (!IDS.has(id)) return NextResponse.rewrite(new URL("/__not-found", req.url));
}

export const config = { matcher: ["/game/:id", "/play/:id"] };
