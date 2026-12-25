import { randomUUID } from "node:crypto";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { RateLimiter, RateLimitRule } from "./rate-limit";
import { createRedisClient } from "./client";
import { createRateLimiter, rateLimitMessage } from "./rate-limit";

const silent = { info: vi.fn(), warn: vi.fn() };
const rule: RateLimitRule = { name: "test", limit: 5, windowSeconds: 10 };

const take = async (limiter: RateLimiter, subject: string, times: number) => {
  const results = [];
  for (let i = 0; i < times; i++) {
    results.push(await limiter.consume(rule, subject));
  }
  return results;
};

function sharedBehaviour(makeLimiter: () => RateLimiter) {
  it("allows the limit at once, then says how long to wait", async () => {
    const results = await take(makeLimiter(), randomUUID(), 6);
    expect(results.slice(0, 5).every((r) => r.allowed)).toBe(true);
    expect(results[5]).toEqual({ allowed: false, retryAfterSeconds: 2 });
  });

  it("counts subjects separately", async () => {
    const limiter = makeLimiter();
    await take(limiter, `${randomUUID()}-a`, 6);
    const [first] = await take(limiter, `${randomUUID()}-b`, 1);
    expect(first?.allowed).toBe(true);
  });

  it("counts rules separately", async () => {
    const limiter = makeLimiter();
    const subject = randomUUID();
    await take(limiter, subject, 6);
    const other = await limiter.consume({ ...rule, name: "other" }, subject);
    expect(other.allowed).toBe(true);
  });

  it("does not charge for a refused call", async () => {
    const limiter = makeLimiter();
    const subject = randomUUID();
    await take(limiter, subject, 5);
    const refused = await take(limiter, subject, 20);
    expect(refused.at(-1)).toEqual({ allowed: false, retryAfterSeconds: 2 });
  });

  it("does not let parallel calls slip past the limit", async () => {
    const limiter = makeLimiter();
    const subject = randomUUID();
    const results = await Promise.all(
      Array.from({ length: 50 }, () => limiter.consume(rule, subject)),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
  });
}

describe("without Redis", () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => void vi.useRealTimers());

  const makeLimiter = () =>
    createRateLimiter(createRedisClient({ url: undefined, logger: silent }));

  sharedBehaviour(makeLimiter);

  it("refills evenly instead of all at once", async () => {
    const limiter = makeLimiter();
    await take(limiter, "s", 5);
    vi.setSystemTime(Date.now() + 2_000);
    const results = await take(limiter, "s", 2);
    expect(results.map((r) => r.allowed)).toEqual([true, false]);
  });
});

const liveUrl = process.env.TEST_REDIS_URL;
describe.skipIf(!liveUrl && !process.env.CI)("with a live Redis", () => {
  const redis = createRedisClient({ url: liveUrl, logger: silent });
  afterAll(() => redis.close());

  sharedBehaviour(() => createRateLimiter(redis));

  it("shares counters between processes", async () => {
    const other = createRedisClient({ url: liveUrl, logger: silent });
    const subject = randomUUID();
    await take(createRateLimiter(redis), subject, 5);
    const [result] = await take(createRateLimiter(other), subject, 1);
    expect(result?.allowed).toBe(false);
    await other.close();
  });
});

describe("rateLimitMessage", () => {
  it.each([
    [1, "1 second."],
    [12, "12 seconds."],
    [60, "1 minute."],
    [61, "2 minutes."],
  ])("describes %i seconds", (seconds, ending) => {
    expect(rateLimitMessage(seconds)).toBe(
      `Too many requests. Please try again in ${ending}`,
    );
  });
});
