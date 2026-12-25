import { createHash } from "node:crypto";

import { getRedis } from "@tutly/redis";

import type { PlatformScore } from ".";

const HOUR_MS = 60 * 60 * 1_000;
const FRESH_MS = 6 * HOUR_MS;
const KEEP_MS = 7 * 24 * HOUR_MS;
const RETRY_AFTER_FAILURE_MS = 10 * 60 * 1_000;

type Stored =
  | { score: PlatformScore; fetchedAt: number }
  | { score: null; fetchedAt: number };

const keyOf = (platform: string, handle: string) =>
  `tutly:coding-score:${platform}:${createHash("sha256").update(handle).digest("base64url")}`;

const store = (
  platform: string,
  handle: string,
  score: PlatformScore | null,
  keepMs: number,
) => {
  const stored = { score, fetchedAt: Date.now() } as Stored;
  return getRedis().run(
    (redis) =>
      redis.set(keyOf(platform, handle), JSON.stringify(stored), "PX", keepMs),
    () => null,
  );
};

export async function fetchAndStoreScore(platform: string, handle: string) {
  const { fetchScore } = await import(".");
  const score = await fetchScore(platform, handle);
  await store(platform, handle, score, KEEP_MS);
  return score;
}

/**
 * Asks the platform only the first time. After six hours the stored score is
 * still returned at once, while a job fetches a new one. Scores are public, so
 * the same handle is shared by everyone who looks at it.
 */
export async function getStoredScore(
  platform: string,
  handle: string,
): Promise<PlatformScore | null> {
  const raw = await getRedis().run(
    (redis) => redis.get(keyOf(platform, handle)),
    () => null,
  );
  if (raw) {
    const { score, fetchedAt } = JSON.parse(raw) as Stored;
    if (score && Date.now() - fetchedAt > FRESH_MS) {
      const [{ enqueueAndForget }, { refreshCodingScore }] = await Promise.all([
        import("../../jobs/enqueue"),
        import("../../jobs/refresh-coding-score"),
      ]);
      void enqueueAndForget(
        refreshCodingScore,
        { platform, handle },
        { key: JSON.stringify([platform, handle, fetchedAt]) },
      );
    }
    return score;
  }

  try {
    return await fetchAndStoreScore(platform, handle);
  } catch (error) {
    await store(platform, handle, null, RETRY_AFTER_FAILURE_MS);
    throw error;
  }
}
