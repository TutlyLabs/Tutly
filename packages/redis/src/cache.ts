import { createHash, randomBytes } from "node:crypto";
import superjson from "superjson";

import type { RedisClient } from "./client";
import { getRedis } from "./client";

/** Who may be given this result. Everything it depends on must be listed. */
export type CacheAudience =
  | { kind: "public" }
  | { kind: "organization"; organizationId: string; role: string }
  | {
      kind: "user";
      organizationId: string | null;
      role: string;
      userId: string;
    };

export type CacheParam = string | number | boolean | null | undefined;

export interface CacheEntry {
  /** Change it whenever the shape of the value changes. */
  name: string;
  audience: CacheAudience;
  params?: Record<string, CacheParam>;
  /** The value is dropped as soon as one of these is invalidated. */
  tags: readonly string[];
  ttlSeconds: number;
}

export interface Cache {
  read<T>(entry: CacheEntry, load: () => Promise<T>): Promise<T>;
  invalidate(tags: readonly string[]): Promise<void>;
}

const TAG_TTL_SECONDS = 24 * 60 * 60;
const MAX_VALUE_LENGTH = 1024 * 1024;

const tagKey = (tag: string) => `tutly:tag:${tag}`;

function identityOf({ name, audience, params = {} }: CacheEntry): string {
  const who =
    audience.kind === "public"
      ? ["public"]
      : audience.kind === "organization"
        ? ["organization", audience.organizationId, audience.role]
        : ["user", audience.organizationId, audience.role, audience.userId];
  const sorted = Object.entries(params)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([name, who, sorted]);
}

interface Envelope {
  /** Compared on read, so a key collision can never cross an audience. */
  identity: string;
  versions: string;
  value: string;
}

/**
 * Each tag has a version, and an entry is valid only while the versions it was
 * stored with are current. Versions are read before loading, so a value loaded
 * while something changed is stored already out of date.
 */
export function createCache(redis: RedisClient): Cache {
  const loading = new Map<string, Promise<unknown>>();

  return {
    async read<T>(entry: CacheEntry, load: () => Promise<T>): Promise<T> {
      const identity = identityOf(entry);
      const digest = createHash("sha256").update(identity).digest("base64url");
      const key = `tutly:cache:${entry.name}:${digest}`;

      const stored = await redis.run(
        (client) => client.mget(key, ...entry.tags.map(tagKey)),
        () => null,
      );
      if (!stored) return load();

      const [raw, ...tagVersions] = stored;
      const versions = JSON.stringify(tagVersions);
      if (raw) {
        const envelope = JSON.parse(raw) as Envelope;
        if (envelope.identity === identity && envelope.versions === versions) {
          return superjson.parse<T>(envelope.value);
        }
      }

      // One load per process, however many requests miss at the same time.
      const loadKey = `${key}:${versions}`;
      const running = loading.get(loadKey) as Promise<T> | undefined;
      if (running) return running;

      const task = load()
        .then(async (value) => {
          const serialized = superjson.stringify(value);
          if (serialized.length <= MAX_VALUE_LENGTH) {
            const envelope: Envelope = {
              identity,
              versions,
              value: serialized,
            };
            // Spread expiry so entries stored together do not expire together.
            const ttlMs = entry.ttlSeconds * (900 + Math.random() * 100);
            await redis.run(
              (client) =>
                client.set(
                  key,
                  JSON.stringify(envelope),
                  "PX",
                  Math.ceil(ttlMs),
                ),
              () => null,
            );
          }
          return value;
        })
        .finally(() => loading.delete(loadKey));
      loading.set(loadKey, task);
      return task;
    },

    async invalidate(tags) {
      if (tags.length === 0) return;
      const version = randomBytes(9).toString("base64url");
      await redis.run(
        (client) =>
          Promise.all(
            [...new Set(tags)].map((tag) =>
              client.set(tagKey(tag), version, "EX", TAG_TTL_SECONDS),
            ),
          ),
        () => null,
      );
    },
  };
}

const globalForCache = globalThis as unknown as { tutlyCache?: Cache };

export function getCache(): Cache {
  globalForCache.tutlyCache ??= createCache(getRedis());
  return globalForCache.tutlyCache;
}
