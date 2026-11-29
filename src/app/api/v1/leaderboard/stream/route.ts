import type { NextRequest } from "next/server";
import { boardBus, leaderboard, parseBoardQuery } from "@/lib/server/boards";

/** Server-Sent Events: pushes a fresh `board` event whenever a round lands for this board's kind. */
export async function GET(req: NextRequest) {
  const { kind, period, metric, limit } = parseBoardQuery(req.nextUrl.searchParams);
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = async () => {
        const rows = await leaderboard(kind, period, metric, limit);
        ctrl.enqueue(enc.encode(`event: board\ndata: ${JSON.stringify({ kind, period, metric, rows })}\n\n`));
      };
      let pending: ReturnType<typeof setTimeout> | null = null;
      const onRound = (e: { kind: string }) => {
        if (e.kind !== kind || pending) return;
        pending = setTimeout(() => { pending = null; void send().catch(() => {}); }, 300); // coalesce bursts
      };
      const ping = setInterval(() => ctrl.enqueue(enc.encode(`: ping\n\n`)), 25_000);
      boardBus.on("round", onRound);
      cleanup = () => { boardBus.off("round", onRound); clearInterval(ping); if (pending) clearTimeout(pending); };
      req.signal.addEventListener("abort", () => { cleanup(); try { ctrl.close(); } catch {} });
      await send();
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store, no-transform", connection: "keep-alive" },
  });
}
