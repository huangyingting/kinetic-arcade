import type { NextRequest } from "next/server";
import { boardBus, loadBoard, parseBoardQuery, type RoundEvent } from "@/lib/server/boards";

/** Server-Sent Events: pushes a fresh `board` event whenever a round lands that affects this board. */
export async function GET(req: NextRequest) {
  const q = parseBoardQuery(req.nextUrl.searchParams);
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = async () => {
        const rows = await loadBoard(q);
        ctrl.enqueue(enc.encode(`event: board\ndata: ${JSON.stringify({ ...q, rows })}\n\n`));
      };
      let pending: ReturnType<typeof setTimeout> | null = null;
      const onRound = (e: RoundEvent) => {
        if ((q.game && e.gameId !== q.game) || pending) return;
        pending = setTimeout(() => { pending = null; void send().catch(() => {}); }, 300); // coalesce bursts
      };
      const ping = setInterval(() => { try { ctrl.enqueue(enc.encode(`: ping\n\n`)); } catch { cleanup(); } }, 25_000);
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
