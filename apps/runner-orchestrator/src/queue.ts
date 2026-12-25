import {
  getRequestContext,
  resolveRequestId,
  runWithRequestContext,
} from "@tutly/logger";

import { env } from "./env.js";
import { processJob } from "./job.js";
import { logger } from "./logger.js";
import { requeueOrFail } from "./recovery.js";
import { ensureRunnerImage, exitForRestart } from "./workdir.js";

type Job = { testRunId: string; enqueuedAt: number; requestId: string };

const pending: Job[] = [];
const active = new Set<string>();

export function getQueueSnapshot() {
  return {
    queueDepth: pending.length,
    active: active.size,
    activeIds: Array.from(active),
    pendingIds: pending.map((job) => job.testRunId),
  };
}

export function isTracked(testRunId: string): boolean {
  return (
    active.has(testRunId) || pending.some((job) => job.testRunId === testRunId)
  );
}

export function enqueue(testRunId: string) {
  if (
    active.has(testRunId) ||
    pending.find((job) => job.testRunId === testRunId)
  ) {
    logger.debug({ testRunId }, "already queued or running, ignoring");
    return;
  }
  pending.push({
    testRunId,
    enqueuedAt: Date.now(),
    requestId: resolveRequestId(getRequestContext().requestId),
  });
  logger.info({ testRunId, depth: pending.length }, "enqueued");
  void tick();
}

let draining = false;

export function isDraining(): boolean {
  return draining;
}

/** Starts nothing new and resolves when the running jobs have finished. */
export async function drainQueue(pollMs = 250): Promise<void> {
  draining = true;
  while (active.size > 0) {
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

let ticking = false;
async function tick() {
  if (ticking || draining) return;
  ticking = true;
  try {
    while (pending.length > 0 && active.size < env.CONCURRENCY) {
      const job = pending.shift();
      if (!job) break;
      active.add(job.testRunId);
      runWithRequestContext({ requestId: job.requestId }, () =>
        runJob(job.testRunId),
      ).finally(() => {
        active.delete(job.testRunId);
        void tick();
      });
    }
  } finally {
    ticking = false;
  }
}

async function runJob(testRunId: string) {
  if (env.USE_DOCKER) await ensureRunnerImage();
  const deadlineMs = env.JOB_TIMEOUT_MS + env.JOB_SETUP_BUDGET_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<"deadline">((resolve) => {
    timer = setTimeout(() => resolve("deadline"), deadlineMs);
  });
  try {
    const result = await Promise.race([
      processJob(testRunId).then(() => "done" as const),
      deadline,
    ]);
    if (result === "deadline") {
      logger.error({ testRunId }, "job exceeded hard deadline");
      await requeueOrFail({ id: testRunId }).catch(() => undefined);
      // A job stuck past its deadline can't be cancelled (blocked in fs/libuv).
      exitForRestart("job deadline exceeded");
    }
  } catch (err) {
    logger.error({ err, testRunId }, "job runner crashed");
  } finally {
    clearTimeout(timer);
  }
}
