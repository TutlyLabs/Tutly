import { TRPCError } from "@trpc/server";
import { getHTTPStatusCodeFromError } from "@trpc/server/http";
import { type NextRequest } from "next/server";

import { createCaller, createTRPCContext } from "@tutly/api";
import { liveRooms } from "@tutly/api/lib/rooms/live";
import { resolveSession } from "@tutly/auth/api-key-session";
import { db } from "@tutly/db";
import { createLogger } from "@tutly/logger";
import { temporaryPasswordBlock } from "@/lib/auth/temporary-password-gate";
import { withRequestContext } from "@/lib/request-context";
import { auth } from "@/server/auth";

const logger = createLogger("web:api:rooms");

/**
 * Stays open while somebody is in a room, and says when to ask again. Being
 * connected is also what shows the others that the person is there.
 */
export const GET = withRequestContext(async (request: NextRequest) => {
  if (liveRooms(db).isClosing) return new Response(null, { status: 503 });
  const roomId = request.nextUrl.searchParams.get("room") ?? "";
  const { user, session, authMethod } = await resolveSession({
    auth,
    db,
    headers: request.headers,
    onError: (err) => logger.error({ err }, "session resolution failed"),
  });
  if (!user || !session) return new Response(null, { status: 401 });
  const passwordBlock = temporaryPasswordBlock({ user });
  if (passwordBlock) return passwordBlock;

  try {
    const context = await createTRPCContext({
      headers: request.headers,
      session: { user, session },
      authMethod,
    });
    // Every rule about who may be in it is there.
    await createCaller(context).rooms.sit({ roomId });
  } catch (error) {
    if (!(error instanceof TRPCError)) throw error;
    const status = getHTTPStatusCodeFromError(error);
    return new Response(null, { status });
  }

  const encoder = new TextEncoder();
  let hangUp: (() => void) | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const close = () => {
        hangUp?.();
        try {
          controller.close();
        } catch {
          // The page has gone already.
        }
      };
      hangUp = liveRooms(db).open(
        { roomId, userId: user.id },
        {
          send: (words) => controller.enqueue(encoder.encode(words)),
          close,
        },
      );
      request.signal.addEventListener("abort", close);
    },
    cancel: () => hangUp?.(),
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // Nobody on the way may collect it before passing it on.
      "Cache-Control": "private, no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
});
