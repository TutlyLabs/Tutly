import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";

import type { Logger } from "@tutly/logger";
import { createLogger } from "@tutly/logger";

import type { RedisClient } from "./client";
import { getRedis } from "./client";

export interface Channel {
  /** Tells every process, this one at once and also without Redis. */
  tell(message: string): Promise<void>;
  /** `null`: some messages may have been missed. Returns how to stop. */
  listen(listener: (message: string | null) => void): () => void;
  close(): Promise<void>;
}

/**
 * Small messages between all processes. Nothing is kept: whoever is not
 * connected misses them, so a message only says that something is new.
 */
export function createChannel(
  name: string,
  {
    url = process.env.REDIS_URL,
    redis = getRedis(),
    logger = createLogger("redis:channel"),
  }: {
    url?: string;
    redis?: RedisClient;
    logger?: Pick<Logger, "warn">;
  } = {},
): Channel {
  const self = randomUUID();
  const listeners = new Set<(message: string | null) => void>();
  let subscriber: Redis | null = null;

  const deliver = (message: string | null) => {
    for (const listener of [...listeners]) listener(message);
  };

  // A connection that listens cannot do anything else, so it is its own.
  function connect() {
    if (subscriber || !url) return;
    subscriber = new Redis(url, {
      maxRetriesPerRequest: null,
      connectTimeout: 5_000,
      retryStrategy: (attempt) => Math.min(attempt * 500, 15_000),
    });
    let isFirst = true;
    let isDown = false;
    subscriber.on("error", (err: unknown) => {
      if (!isDown) logger.warn({ err, name }, "channel lost its connection");
      isDown = true;
    });
    subscriber.on("ready", () => {
      isDown = false;
      if (!isFirst) deliver(null);
      isFirst = false;
    });
    subscriber.on("message", (_name: string, text: string) => {
      const [from, message = ""] = text.split(/ (.*)/s);
      if (from !== self) deliver(message);
    });
    subscriber.subscribe(name).catch(() => undefined);
  }

  return {
    async tell(message) {
      deliver(message);
      await redis.run(
        (client) => client.publish(name, `${self} ${message}`),
        () => 0,
      );
    },
    listen(listener) {
      listeners.add(listener);
      connect();
      return () => void listeners.delete(listener);
    },
    async close() {
      listeners.clear();
      subscriber?.disconnect();
      subscriber = null;
      await Promise.resolve();
    },
  };
}
