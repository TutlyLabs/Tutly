import { TRPCError } from "@trpc/server";

import type { RateLimiter, RateLimitRule } from "@tutly/redis";
import { resolveClientIp } from "@tutly/auth/client-ip";
import { getRateLimiter, rateLimitMessage } from "@tutly/redis";

import type { TRPCContext } from "../trpc";

const MINUTE = 60;

export const USER_LIMIT: RateLimitRule = {
  name: "api:user",
  limit: 600,
  windowSeconds: MINUTE,
};

/** Shared by everyone on one network, so it only stops floods. */
export const ANONYMOUS_LIMIT: RateLimitRule = {
  name: "api:address",
  limit: 6_000,
  windowSeconds: MINUTE,
};

const rule = (
  name: string,
  limit: number,
  windowSeconds: number,
): RateLimitRule => ({ name: `api:${name}`, limit, windowSeconds });

const ai = rule("ai", 20, 5 * MINUTE);
const codeExecution = rule("code-execution", 30, 5 * MINUTE);
const upload = rule("upload", 60, 5 * MINUTE);
export const REPOSITORY_UPLOAD_LIMIT = rule(
  "repository-upload",
  20,
  5 * MINUTE,
);

/** Applied per user on top of `USER_LIMIT`. */
export const PROCEDURE_LIMITS: Record<string, RateLimitRule> = {
  "aiQuery.executeAIQueryCombined": ai,
  "aiQuery.getAvailableModels": ai,
  "gemini.validateApiKey": ai,

  "submissions.createSubmission": codeExecution,
  "submissions.submitExternalLink": codeExecution,
  "submissions.submitWorkspace": codeExecution,
  "testRuns.runVisible": codeExecution,
  "testRuns.enqueueOfficial": rule("code-execution-staff", 120, 5 * MINUTE),
  "testRuns.rerunAllForAssignment": rule("bulk-rerun", 10, 10 * MINUTE),

  "exercises.run": rule("exercise-run", 90, 5 * MINUTE),
  "exercises.handIn": codeExecution,
  "exercises.tryOut": rule("exercise-try", 120, 5 * MINUTE),

  "fileupload.createFileAndGetUploadUrl": upload,
  "videos.requestUpload": upload,
  "portfolio.add": upload,
  "portfolio.update": upload,
  "portfolio.setPicture": upload,

  "search.find": rule("search", 120, MINUTE),
  "search.globalSearch": rule("search", 120, MINUTE),

  "codingPlatforms.getPlatformScores": rule("coding-scores", 30, 5 * MINUTE),
  "codingPlatforms.validatePlatformHandles": rule(
    "coding-handles",
    20,
    5 * MINUTE,
  ),

  "users.bulkUpsert": rule("bulk-import", 20, 10 * MINUTE),
  "userImports.start": rule("bulk-import", 20, 10 * MINUTE),
  "questions.import": rule("question-import", 30, 10 * MINUTE),
  "users.changePassword": rule("change-password", 10, 15 * MINUTE),
  "users.instructor_resetPassword": rule("staff-reset", 60, 5 * MINUTE),
};

export class RateLimitedError extends TRPCError {
  constructor(readonly retryAfterSeconds: number) {
    super({
      code: "TOO_MANY_REQUESTS",
      message: rateLimitMessage(retryAfterSeconds),
    });
  }
}

/** Runs once per procedure call, so a batch is charged for each of its calls. */
export async function enforceRateLimit(
  ctx: Pick<TRPCContext, "session" | "headers" | "internal">,
  path: string,
  limiter: RateLimiter = getRateLimiter(),
): Promise<void> {
  if (ctx.internal) return;

  const userId = ctx.session?.user?.id;
  const checks: Array<Promise<{ retryAfterSeconds: number }>> = [];

  if (userId) {
    checks.push(limiter.consume(USER_LIMIT, userId));
    const specific = PROCEDURE_LIMITS[path];
    if (specific) checks.push(limiter.consume(specific, userId));
  } else {
    const address = resolveClientIp(ctx.headers);
    if (address) checks.push(limiter.consume(ANONYMOUS_LIMIT, address));
  }

  const waits = (await Promise.all(checks)).map((r) => r.retryAfterSeconds);
  const wait = Math.max(0, ...waits);
  if (wait > 0) throw new RateLimitedError(wait);
}

/** Adds `retryAfterSeconds` to the error data the client receives. */
export function withRetryAfter<T extends { data: object }>(opts: {
  shape: T;
  error: TRPCError;
}) {
  const { shape, error } = opts;
  if (!(error instanceof RateLimitedError)) return shape;
  return {
    ...shape,
    data: { ...shape.data, retryAfterSeconds: error.retryAfterSeconds },
  };
}

/** `Retry-After` for responses whose headers are sent after the calls finish. */
export function retryAfterHeaders(errors: readonly TRPCError[]) {
  const waits = errors.map((error) =>
    error instanceof RateLimitedError ? error.retryAfterSeconds : 0,
  );
  const wait = Math.max(0, ...waits);
  return wait > 0 ? { "Retry-After": String(wait) } : undefined;
}

/** For plain route handlers: a 429 response, or null when the call may go on. */
export async function rateLimitResponse(
  rule: RateLimitRule,
  subject: string,
  limiter: RateLimiter = getRateLimiter(),
): Promise<Response | null> {
  const { retryAfterSeconds } = await limiter.consume(rule, subject);
  if (retryAfterSeconds === 0) return null;
  return Response.json(
    { error: rateLimitMessage(retryAfterSeconds) },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}
