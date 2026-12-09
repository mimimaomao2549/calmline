import { getStore } from "@/lib/store.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = getStore();
  const encoder = new TextEncoder();

  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          cleanup();
        }
      };

      send(store.getSnapshot());

      const onUpdate = (snapshot: unknown) => send(snapshot);
      store.on("update", onUpdate);

      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          cleanup();
        }
      }, 20000);

      cleanup = () => {
        clearInterval(keepAlive);
        store.off("update", onUpdate);
      };
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
