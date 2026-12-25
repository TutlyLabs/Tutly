import { Redis } from "ioredis";

export const QUEUE_PREFIX = "tutly:jobs";

/** Set by running workers. Without it, work is done where it is requested. */
export const WORKER_KEY = "tutly:jobs-worker";
export const WORKER_KEY_TTL_SECONDS = 45;

export function createQueueConnection(
  url: string,
  role: "producer" | "worker",
): Redis {
  return new Redis(url, {
    // Workers block on Redis and must wait out an outage; producers must not.
    maxRetriesPerRequest: role === "worker" ? null : 1,
    enableOfflineQueue: role === "worker",
    connectTimeout: 5_000,
    retryStrategy: (attempt) => Math.min(attempt * 500, 15_000),
  });
}
