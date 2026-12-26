import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { type NextRequest } from "next/server";

import { appRouter, createTRPCContext } from "@tutly/api";
import { retryAfterHeaders } from "@tutly/api/lib/rate-limit";
import { resolveSession } from "@tutly/auth/api-key-session";
import { db } from "@tutly/db";
import { createLogger } from "@tutly/logger";
import { auth } from "@/server/auth";
import { withRequestContext } from "@/lib/request-context";

const logger = createLogger("web:api:trpc");

const handler = withRequestContext(async (req: NextRequest) => {
  // Cookie, session bearer token or API key; all yield the same session shape.
  const { user, session, authMethod } = await resolveSession({
    auth,
    db,
    headers: req.headers,
    onError: (err) => logger.error({ err }, "session resolution failed"),
  });

  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: () =>
      createTRPCContext({
        headers: req.headers,
        session: user && session ? { user, session } : null,
        authMethod,
      }),
    responseMeta: ({ errors }) => ({
      headers: {
        "Cache-Control": "private, no-store",
        ...retryAfterHeaders(errors),
      },
    }),
    onError:
      process.env.NODE_ENV === "development"
        ? ({ path, error }) => {
            logger.error(
              { err: error, path: path ?? "<no-path>" },
              "trpc handler failed",
            );
          }
        : undefined,
  });
});

export { handler as GET, handler as POST };
