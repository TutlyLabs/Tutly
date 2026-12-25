import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createRateLimiter, createRedisClient } from "@tutly/redis";

import type { TRPCContext } from "../trpc";
import { appRouter } from "../root";
import { createTRPCRouter, protectedProcedure, publicProcedure } from "../trpc";
import {
  ANONYMOUS_LIMIT,
  enforceRateLimit,
  PROCEDURE_LIMITS,
  RateLimitedError,
  rateLimitResponse,
  retryAfterHeaders,
  USER_LIMIT,
} from "./rate-limit";

vi.mock("@tutly/db", () => ({ db: {} }));

beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => void vi.useRealTimers());

const silent = { info: vi.fn(), warn: vi.fn() };
const newLimiter = () =>
  createRateLimiter(createRedisClient({ url: undefined, logger: silent }));

function context(userId: string | null, address?: string): TRPCContext {
  return {
    db: {},
    session: userId ? { user: { id: userId, role: "STUDENT" } } : null,
    token: null,
    source: "test",
    headers: new Headers(address ? { "x-forwarded-for": address } : {}),
    authMethod: "session",
  } as unknown as TRPCContext;
}

const attempt = (ctx: TRPCContext, path: string, limiter = newLimiter()) =>
  enforceRateLimit(ctx, path, limiter).then(
    () => null,
    (error: unknown) => error,
  );

describe("PROCEDURE_LIMITS", () => {
  it("only names procedures that exist", () => {
    const known = Object.keys(appRouter._def.procedures);
    const unknown = Object.keys(PROCEDURE_LIMITS).filter(
      (path) => !known.includes(path),
    );
    expect(unknown).toEqual([]);
  });
});

describe("enforceRateLimit", () => {
  it("limits each user on their own, even behind one address", async () => {
    const limiter = newLimiter();
    for (let i = 0; i < USER_LIMIT.limit; i++) {
      await enforceRateLimit(context("a", "203.0.113.7"), "x.y", limiter);
    }
    expect(
      await attempt(context("a", "203.0.113.7"), "x.y", limiter),
    ).toBeInstanceOf(RateLimitedError);
    expect(
      await attempt(context("b", "203.0.113.7"), "x.y", limiter),
    ).toBeNull();
  });

  it("applies the stricter limit only to its procedures", async () => {
    const limiter = newLimiter();
    const path = "aiQuery.executeAIQueryCombined";
    for (let i = 0; i < PROCEDURE_LIMITS[path]!.limit; i++) {
      await enforceRateLimit(context("a"), path, limiter);
    }
    const refused = await attempt(context("a"), path, limiter);
    expect(refused).toMatchObject({
      code: "TOO_MANY_REQUESTS",
      retryAfterSeconds: 15,
      message: "Too many requests. Please try again in 15 seconds.",
    });
    expect(
      await attempt(context("a"), "courses.getAllCourses", limiter),
    ).toBeNull();
  });

  it("gives signed-out visitors on one network a generous shared limit", async () => {
    const limiter = newLimiter();
    const visitor = context(null, "203.0.113.7");
    for (let i = 0; i < ANONYMOUS_LIMIT.limit; i++) {
      await enforceRateLimit(visitor, "featureFlags.isEnabled", limiter);
    }
    expect(
      await attempt(visitor, "featureFlags.isEnabled", limiter),
    ).toBeInstanceOf(RateLimitedError);
  });

  it("does not count work done by background jobs", async () => {
    const limiter = { consume: vi.fn() };
    const job = { ...context("a"), internal: true as const };
    await enforceRateLimit(job, "users.bulkUpsert", limiter);
    expect(limiter.consume).not.toHaveBeenCalled();
  });

  it("does not put visitors with an unknown address in one bucket", async () => {
    const limiter = { consume: vi.fn() };
    await enforceRateLimit(context(null), "featureFlags.isEnabled", limiter);
    expect(limiter.consume).not.toHaveBeenCalled();
  });
});

describe("over HTTP", () => {
  const router = createTRPCRouter({
    ping: protectedProcedure.query(() => "ok"),
    open: publicProcedure.query(() => "ok"),
  });

  const send = (calls: number, userId: string) => {
    const paths = Array(calls).fill("ping").join(",");
    const url = `http://test/api/trpc/${paths}?batch=1`;
    return fetchRequestHandler({
      endpoint: "/api/trpc",
      req: new Request(url),
      router,
      createContext: () => context(userId),
      responseMeta: ({ errors }) => ({ headers: retryAfterHeaders(errors) }),
    });
  };

  beforeEach(() => {
    vi.stubEnv("REDIS_URL", "");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("charges a batch for every call in it", async () => {
    const response = await send(USER_LIMIT.limit + 3, "batcher");
    const results = (await response.json()) as Array<{
      error?: { json: { data: Record<string, unknown> } };
    }>;

    const refused = results.flatMap((r) => (r.error ? [r.error.json] : []));
    expect(refused).toHaveLength(3);
    expect(refused[0]?.data).toMatchObject({
      code: "TOO_MANY_REQUESTS",
      httpStatus: 429,
      retryAfterSeconds: 1,
    });
    expect(response.headers.get("retry-after")).toBe("1");
  });

  it("answers a single refused call with status 429", async () => {
    await send(USER_LIMIT.limit, "single");
    const response = await send(1, "single");
    expect(response.status).toBe(429);
  });
});

describe("rateLimitResponse", () => {
  it("is a 429 with the wait, once the limit is used up", async () => {
    const limiter = newLimiter();
    const rule = { name: "t", limit: 1, windowSeconds: 30 };
    expect(await rateLimitResponse(rule, "a", limiter)).toBeNull();

    const refused = await rateLimitResponse(rule, "a", limiter);
    expect(refused?.status).toBe(429);
    expect(refused?.headers.get("retry-after")).toBe("30");
  });
});
