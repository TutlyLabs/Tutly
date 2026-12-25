import type { Job } from "bullmq";
import { UnrecoverableError, Worker } from "bullmq";

import { db } from "@tutly/db";
import { createLogger } from "@tutly/logger";
import { getRedis } from "@tutly/redis";

import type { JobDefinition, JobLane } from "./define";
import type { StoredInput } from "./run-job";
import {
  createQueueConnection,
  QUEUE_PREFIX,
  WORKER_KEY,
  WORKER_KEY_TTL_SECONDS,
} from "./connection";
import { PermanentJobError } from "./define";
import { closeQueues, getQueue, jobOptions } from "./enqueue";
import { runStored } from "./run-job";

const logger = createLogger("api:jobs");

const LANES: Record<
  JobLane,
  { concurrency: number; limiter?: { max: number; duration: number } }
> = {
  default: { concurrency: 4 },
  bulk: { concurrency: 1 },
  email: { concurrency: 1, limiter: { max: 2, duration: 1_100 } },
};

interface Lifecycle {
  shutdownHooks: Array<() => Promise<void> | void>;
}

/** Shared with the server's start script, which runs the hooks on shutdown. */
const LIFECYCLE = Symbol.for("tutly.lifecycle");

const globals = globalThis as unknown as {
  tutlyJobWorker?: { stop: () => Promise<void> };
} & Record<symbol, Lifecycle | undefined>;

/** Schedules every repeating job and removes ones that no longer exist. */
async function syncSchedules(jobs: readonly JobDefinition[]) {
  for (const lane of Object.keys(LANES) as JobLane[]) {
    const queue = getQueue(lane);
    if (!queue) return;
    const repeating = jobs.filter((job) => job.lane === lane && job.repeat);
    for (const job of repeating) {
      await queue.upsertJobScheduler(
        job.name,
        { pattern: job.repeat!.pattern, tz: job.repeat!.timezone },
        { name: job.name, data: { input: {} }, opts: jobOptions(job) },
      );
    }
    for (const { key } of await queue.getJobSchedulers()) {
      if (key && !repeating.some((job) => job.name === key)) {
        await queue.removeJobScheduler(key);
      }
    }
  }
}

/** Starts working on queued jobs in this process. */
export function startJobWorker(jobs: readonly JobDefinition[]): void {
  const url = process.env.REDIS_URL;
  if (!url || globals.tutlyJobWorker) return;

  const byName = new Map(jobs.map((job) => [job.name, job]));
  const connection = createQueueConnection(url, "worker");
  connection.on("error", () => undefined);

  const runQueued = async (job: Job<StoredInput>) => {
    const definition = byName.get(job.name);
    if (!definition) throw new UnrecoverableError(`unknown job ${job.name}`);
    try {
      return await runStored(definition, job.data, {
        db,
        jobId: job.id ?? job.name,
        attempt: job.attemptsMade + 1,
        reportProgress: (progress) => job.updateProgress(progress),
      });
    } catch (err) {
      if (err instanceof PermanentJobError) {
        throw new UnrecoverableError(err.message);
      }
      throw err;
    }
  };

  const workers = Object.entries(LANES).map(([lane, options]) => {
    const worker = new Worker<StoredInput>(lane, runQueued, {
      ...options,
      connection,
      prefix: QUEUE_PREFIX,
      // How soon the jobs of a server that was killed are taken over.
      lockDuration: 30_000,
      stalledInterval: 15_000,
      maxStalledCount: 2,
      drainDelay: 30,
    });
    worker.on("failed", (job, err) =>
      logger.error(
        {
          err,
          job: job?.name,
          jobId: job?.id,
          attempt: job?.attemptsMade,
          isFinal: !job || job.attemptsMade >= (job.opts.attempts ?? 1),
        },
        "job failed",
      ),
    );
    worker.on("error", () => undefined);
    return worker;
  });

  const announce = () =>
    getRedis().run(
      (redis) => redis.set(WORKER_KEY, "1", "EX", WORKER_KEY_TTL_SECONDS),
      () => null,
    );
  void announce();
  const heartbeat = setInterval(
    () => void announce(),
    (WORKER_KEY_TTL_SECONDS * 1_000) / 3,
  );
  heartbeat.unref();

  void syncSchedules(jobs).catch((err: unknown) =>
    logger.error({ err }, "could not schedule repeating jobs"),
  );

  let stopping: Promise<void> | undefined;
  const stop = () =>
    (stopping ??= (async () => {
      clearInterval(heartbeat);
      // Running jobs finish; one that cannot is retried by the next worker.
      await Promise.allSettled(workers.map((worker) => worker.close()));
      await closeQueues();
      connection.disconnect();
      globals.tutlyJobWorker = undefined;
    })());
  globals.tutlyJobWorker = { stop };

  const lifecycle = globals[LIFECYCLE];
  if (lifecycle) lifecycle.shutdownHooks.push(stop);
  else process.once("SIGTERM", () => void stop());

  logger.info({ jobs: jobs.length }, "job worker started");
}

export async function stopJobWorker(): Promise<void> {
  await globals.tutlyJobWorker?.stop();
}
