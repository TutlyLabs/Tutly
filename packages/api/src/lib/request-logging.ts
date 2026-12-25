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
}

type ProcedureResult = { ok: true } | { ok: false; error: { code: string; cause?: unknown } };

/**
 * Gives every line logged during a procedure its request, user and
 * organisation id, and logs a failure once. Never logs the input.
 */
export function withRequestLogging<T extends ProcedureResult>(
  { path, type, ctx }: ProcedureCall & { ctx: Pick<TRPCContext, "session" | "headers"> },
  next: () => Promise<T>,
): Promise<T> {
  const user = ctx.session?.user;
  const requestId =
    getRequestContext().requestId ?? resolveRequestId(ctx.headers.get(REQUEST_ID_HEADER));

  return runWithRequestContext(
    { requestId, userId: user?.id, organizationId: user?.organizationId ?? undefined },
    async () => {
      const start = performance.now();
      const result = await next();
      if (result.ok) return result;

      const durationMs = Math.round(performance.now() - start);
      const { code, cause } = result.error;
      if (SERVER_FAULTS.has(code)) {
        logger.error({ path, type, durationMs, code, err: cause }, "trpc request failed");
      } else {
        logger.warn({ path, type, durationMs, code }, "trpc request rejected");
      }
      return result;
    },
  );
}

export async function withTiming<T extends ProcedureResult>(
  { path, type }: ProcedureCall,
  next: () => Promise<T>,
): Promise<T> {
  const start = performance.now();
  const result = await next();
  if (result.ok) {
    const durationMs = Math.round(performance.now() - start);
    logger.info({ path, type, durationMs }, "trpc request completed");
  }
  return result;
}
