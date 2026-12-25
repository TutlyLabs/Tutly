import {
  createLogger,
  getRequestContext,
  REQUEST_ID_HEADER,
  resolveRequestId,
  runWithRequestContext,
} from "@tutly/logger";

import type { TRPCContext } from "../trpc";

const logger = createLogger("api:trpc");

const SERVER_FAULTS: ReadonlySet<string> = new Set([
  "INTERNAL_SERVER_ERROR",
  "NOT_IMPLEMENTED",
  "BAD_GATEWAY",
  "SERVICE_UNAVAILABLE",
  "GATEWAY_TIMEOUT",
]);

interface ProcedureCall {
  path: string;
  type: string;
  ctx: Pick<TRPCContext, "session" | "headers">;
}

type ProcedureResult =
  | { ok: true }
  | { ok: false; error: { code: string; cause?: unknown } };

/**
 * Gives every line logged during a procedure its request, user and
 * organisation id, then logs one outcome line. Never logs the input.
 */
export function withProcedureLogging<T extends ProcedureResult>(
  { path, type, ctx }: ProcedureCall,
  next: () => Promise<T>,
): Promise<T> {
  const user = ctx.session?.user;
  const requestId =
    getRequestContext().requestId ??
    resolveRequestId(ctx.headers.get(REQUEST_ID_HEADER));

  return runWithRequestContext(
    {
      requestId,
      userId: user?.id,
      organizationId: user?.organizationId ?? undefined,
    },
    async () => {
      const start = performance.now();
      const result = await next();
      const durationMs = Math.round(performance.now() - start);

      if (result.ok) {
        logger.info({ path, type, durationMs }, "trpc request completed");
        return result;
      }

      const { code, cause } = result.error;
      if (SERVER_FAULTS.has(code)) {
        logger.error(
          { path, type, durationMs, code, err: cause },
          "trpc request failed",
        );
      } else {
        logger.warn({ path, type, durationMs, code }, "trpc request rejected");
      }
      return result;
    },
  );
}
