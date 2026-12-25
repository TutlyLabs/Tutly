import { Redis } from "ioredis";

import type { Logger } from "@tutly/logger";
import { createLogger } from "@tutly/logger";

export interface RedisClientOptions {
  url: string | undefined;
  logger?: Pick<Logger, "info" | "warn">;
  /** Upper bound on how long one call to `run` may hold a request. */
  commandTimeoutMs?: number;
  /** How long the very first caller waits for the initial connection. */
  firstConnectWaitMs?: number;
  /** Consecutive failures before Redis is skipped for `pauseMs`. */
  failureLimit?: number;
  pauseMs?: number;
}

export interface RedisClient {
  readonly enabled: boolean;
  /**
   * Runs `operation` against Redis, or `fallback` when Redis is not configured,
   * not reachable or too slow. Only errors thrown by `fallback` reach the caller.
   */
  run<T>(
    operation: (redis: Redis) => Promise<T>,
    fallback: () => T | Promise<T>,
  ): Promise<T>;
  close(): Promise<void>;
}

const RECONNECT_STEP_MS = 500;
const RECONNECT_MAX_MS = 15_000;
const LOG_INTERVAL_MS = 60_000;

/** Redis answered, so it is up; the command itself was refused. */
const isReplyError = (err: unknown) =>
  err instanceof Error && err.name === "ReplyError";

function settleWithin<T>(promise: Promise<T>, ms: number, message: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function createRedisClient({
  url,
  logger = createLogger("redis"),
  commandTimeoutMs = 250,
  firstConnectWaitMs = 500,
  failureLimit = 3,
  pauseMs = 5_000,
}: RedisClientOptions): RedisClient {
  if (!url) {
    let announced = false;
    return {
      enabled: false,
      async run(_operation, fallback) {
        if (!announced) {
          announced = true;
          logger.info("REDIS_URL is not set, running without Redis");
        }
        return fallback();
      },
      close: () => Promise.resolve(),
    };
  }

  let redis: Redis | null = null;
  let firstConnect: Promise<void> | null = null;
  let failures = 0;
  let pausedUntil = 0;
  let outageLogged = false;
  let lastWarningAt = -Infinity;

  const warn = (err: unknown, message: string) => {
    if (Date.now() - lastWarningAt < LOG_INTERVAL_MS) return false;
    lastWarningAt = Date.now();
    logger.warn({ err }, message);
    return true;
  };

  const markDown = (err: unknown) => {
    if (outageLogged) return;
    outageLogged = warn(err, "redis unavailable, continuing without it");
  };

  const markUp = () => {
    if (outageLogged) logger.info("redis available again");
    outageLogged = false;
    failures = 0;
    pausedUntil = 0;
  };

  const connect = () => {
    if (redis) return redis;
    redis = new Redis(url, {
      lazyConnect: true,
      enableOfflineQueue: false,
      enableAutoPipelining: true,
      autoResendUnfulfilledCommands: false,
      maxRetriesPerRequest: 0,
      connectTimeout: 2_000,
      commandTimeout: commandTimeoutMs,
      retryStrategy: (attempt) =>
        Math.min(attempt * RECONNECT_STEP_MS, RECONNECT_MAX_MS),
    });
    redis.on("error", markDown);
    firstConnect = redis.connect().catch(markDown);
    return redis;
  };

  return {
    enabled: true,

    async run(operation, fallback) {
      if (Date.now() < pausedUntil) return fallback();

      const client = connect();
      if (client.status !== "ready" && firstConnect) {
        await settleWithin(firstConnect, firstConnectWaitMs, "").catch(
          () => undefined,
        );
        firstConnect = null;
      }
      if (client.status !== "ready") return fallback();

      let result;
      try {
        result = await settleWithin(
          operation(client),
          commandTimeoutMs,
          "redis operation timed out",
        );
      } catch (err) {
        if (isReplyError(err)) {
          warn(err, "redis refused a command");
          return fallback();
        }
        failures += 1;
        if (failures >= failureLimit) pausedUntil = Date.now() + pauseMs;
        markDown(err);
        return fallback();
      }
      markUp();
      return result;
    },

    async close() {
      const client = redis;
      redis = null;
      firstConnect = null;
      client?.disconnect();
      await Promise.resolve();
    },
  };
}

const globalForRedis = globalThis as unknown as {
  tutlyRedis: RedisClient | undefined;
};

/** One connection per process, shared by every bundle that imports this. */
export function getRedis(): RedisClient {
  globalForRedis.tutlyRedis ??= createRedisClient({
    url: process.env.REDIS_URL,
  });
  return globalForRedis.tutlyRedis;
}
