import { createHash } from "node:crypto";

import type { RedisClient } from "./client";
import { getRedis } from "./client";

export interface RateLimitRule {
  /** Part of the storage key; two rules with one name share their counters. */
  name: string;
  /** Calls allowed at once, and refilled evenly over `windowSeconds`. */
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Whole seconds until the same call would be allowed; 0 when allowed. */
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(
    rule: RateLimitRule,
    subject: string,
    cost?: number,
  ): Promise<RateLimitResult>;
}

const MAX_LOCAL_KEYS = 20_000;

// Stores one timestamp per key: when the subject's allowance is full again.
const CONSUME_SCRIPT = `
local time = redis.call('TIME')
local now = time[1] * 1000 + math.floor(time[2] / 1000)
local window = tonumber(ARGV[1])
local cost = tonumber(ARGV[2])
local full_at = tonumber(redis.call('GET', KEYS[1]) or 0)
if full_at < now then full_at = now end
local next_full_at = full_at + cost
local wait = next_full_at - now - window
if wait > 0 then return math.ceil(wait) end
redis.call('SET', KEYS[1], string.format('%.3f', next_full_at), 'PX', math.ceil(next_full_at - now))
return 0
`;

const toResult = (waitMs: number): RateLimitResult => ({
  allowed: waitMs <= 0,
  retryAfterSeconds: Math.max(0, Math.ceil(waitMs / 1_000)),
});

/** Used while Redis is unavailable, so each process then counts on its own. */
function createLocalStore() {
  const fullAt = new Map<string, number>();

  const prune = (now: number) => {
    for (const [key, at] of fullAt) if (at <= now) fullAt.delete(key);
    for (const key of fullAt.keys()) {
      if (fullAt.size < MAX_LOCAL_KEYS) break;
      fullAt.delete(key);
    }
  };

  return (key: string, windowMs: number, costMs: number) => {
    const now = Date.now();
    const nextFullAt = Math.max(fullAt.get(key) ?? 0, now) + costMs;
    const waitMs = nextFullAt - now - windowMs;
    if (waitMs > 0) return Math.ceil(waitMs);
    if (fullAt.size >= MAX_LOCAL_KEYS) prune(now);
    fullAt.set(key, nextFullAt);
    return 0;
  };
}

export function createRateLimiter(redis: RedisClient): RateLimiter {
  const consumeLocally = createLocalStore();

  return {
    async consume(rule, subject, cost = 1) {
      const windowMs = rule.windowSeconds * 1_000;
      const costMs = (windowMs / rule.limit) * cost;
      const digest = createHash("sha256").update(subject).digest("base64url");
      const key = `tutly:limit:${rule.name}:${digest}`;

      const waitMs = await redis.run(
        async (client) =>
          Number(await client.eval(CONSUME_SCRIPT, 1, key, windowMs, costMs)),
        () => consumeLocally(key, windowMs, costMs),
      );
      return toResult(waitMs);
    },
  };
}

const globalForLimiter = globalThis as unknown as {
  tutlyRateLimiter: RateLimiter | undefined;
};

export function getRateLimiter(): RateLimiter {
  globalForLimiter.tutlyRateLimiter ??= createRateLimiter(getRedis());
  return globalForLimiter.tutlyRateLimiter;
}

export function rateLimitMessage(retryAfterSeconds: number): string {
  const [amount, unit] =
    retryAfterSeconds < 60
      ? [Math.max(1, retryAfterSeconds), "second"]
      : [Math.ceil(retryAfterSeconds / 60), "minute"];
  return `Too many requests. Please try again in ${amount} ${unit}${amount === 1 ? "" : "s"}.`;
}
