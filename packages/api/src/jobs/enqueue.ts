import { createHash, randomUUID } from "node:crypto";
import type { JobsOptions } from "bullmq";
import { Job, Queue } from "bullmq";

import { db } from "@tutly/db";
import { createLogger } from "@tutly/logger";
import { getRedis } from "@tutly/redis";

import type { JobContext, JobDefinition, JobLane, JobProgress } from "./define";
import { createQueueConnection, QUEUE_PREFIX, WORKER_KEY } from "./connection";
import { PermanentJobError } from "./define";
import { storeInput } from "./run-job";

const logger = createLogger("api:jobs");

const ADD_TIMEOUT_MS = 1_000;
const DAY_SECONDS = 24 * 60 * 60;

export interface EnqueueOptions {
  /** While a job with the same name and key is stored, a second is ignored. */
  key?: string;
  delayMs?: number;
  /** The user who may look at the job with `getJobStatus`. */
  owner?: string;
}

export interface EnqueuedJob<TResult> {
  id: string;
  /** Set when the work runs in this process because no worker can take it. */
  local?: Promise<TResult>;
}

export const jobOptions = (
  job: Pick<JobDefinition, "attempts" | "backoffMs">,
): JobsOptions => ({
  attempts: job.attempts,
  backoff: { type: "exponential", delay: job.backoffMs, jitter: 0.5 },
  removeOnComplete: { age: DAY_SECONDS, count: 1_000 },
  removeOnFail: { age: 7 * DAY_SECONDS, count: 1_000 },
});

/** BullMQ does not allow ":" in ids. */
export const jobIdFor = (name: string, key: string) =>
  createHash("sha256")
    .update(JSON.stringify([name, key]))
    .digest("hex")
    .slice(0, 40);

const queues = new Map<JobLane, Queue>();
let producer: ReturnType<typeof createQueueConnection> | undefined;

export function getQueue(lane: JobLane): Queue | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  let queue = queues.get(lane);
  if (!queue) {
    if (!producer) {
      producer = createQueueConnection(url, "producer");
      // getRedis() already reports outages.
      producer.on("error", () => undefined);
    }
    queue = new Queue(lane, { connection: producer, prefix: QUEUE_PREFIX });
    queue.on("error", () => undefined);
    queues.set(lane, queue);
  }
  return queue;
}

export async function closeQueues(): Promise<void> {
  await Promise.allSettled([...queues.values()].map((queue) => queue.close()));
  queues.clear();
  producer?.disconnect();
  producer = undefined;
}

const hasWorker = () =>
  getRedis().run(
    async (redis) => (await redis.exists(WORKER_KEY)) === 1,
    () => false,
  );

function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("queue did not answer")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Hands work to the queue. When there is no Redis or no running worker, the
 * work starts in this process instead, so it is done either way. Never rejects
 * because of the queue; input that does not match the job is a bug and does.
 */
export async function enqueue<TInput, TResult>(
  job: JobDefinition<TInput, TResult>,
  input: TInput,
  { key, delayMs = 0, owner }: EnqueueOptions = {},
): Promise<EnqueuedJob<TResult>> {
  const parsed = job.input.parse(input);
  const id = key === undefined ? randomUUID() : jobIdFor(job.name, key);

  const queue = getQueue(job.lane);
  if (queue && (await hasWorker())) {
    const stored = storeInput(job as JobDefinition<never>, parsed);
    if (stored) {
      try {
        await within(
          queue.add(
            job.name,
            { ...stored, owner },
            {
              ...jobOptions(job),
              jobId: id,
              delay: delayMs,
            },
          ),
          ADD_TIMEOUT_MS,
        );
        return { id };
      } catch (err) {
        logger.warn({ err, job: job.name }, "could not queue, running here");
      }
    } else {
      logger.warn({ job: job.name }, "no secret to encrypt with, running here");
    }
  }
  return { id, local: runHere(job, parsed, id, delayMs, owner) };
}

interface LocalJob {
  owner?: string;
  work: Promise<unknown>;
  status: JobStatus;
}

const KEEP_LOCAL_MS = 60 * 60 * 1_000;
const localJobs = new Map<string, LocalJob>();
let lastTurn: Promise<unknown> = Promise.resolve();

const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** One attempt at a time per process, so a burst cannot starve requests. */
function takeTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = lastTurn.then(work);
  lastTurn = turn.catch(() => undefined);
  return turn;
}

function runHere<TInput, TResult>(
  job: JobDefinition<TInput, TResult>,
  input: TInput,
  id: string,
  delayMs: number,
  owner: string | undefined,
): Promise<TResult> {
  const existing = localJobs.get(id);
  if (existing) return existing.work as Promise<TResult>;

  const attemptAll = async () => {
    if (delayMs > 0) await pause(delayMs);
    for (let attempt = 1; ; attempt++) {
      const context: JobContext = {
        db,
        jobId: id,
        attempt,
        reportProgress: (progress) => {
          record.status = { state: "running", progress };
          return Promise.resolve();
        },
      };
      try {
        const result = await takeTurn(() => job.run(input, context));
        record.status = { state: "completed", result };
        return result;
      } catch (err) {
        const isFinal =
          attempt >= job.attempts || err instanceof PermanentJobError;
        logger.error({ err, job: job.name, attempt, isFinal }, "job failed");
        if (isFinal) {
          record.status = { state: "failed" };
          throw err;
        }
        await pause(job.backoffMs * 2 ** (attempt - 1));
      }
    }
  };

  const record: LocalJob = {
    owner,
    work: Promise.resolve(),
    status: { state: "running", progress: null },
  };
  localJobs.set(id, record);
  const work = attemptAll();
  record.work = work;
  // Kept for a while so its owner can see how it ended.
  void work
    .catch(() => undefined)
    .then(() => setTimeout(() => localJobs.delete(id), KEEP_LOCAL_MS).unref());
  return work;
}

export type JobStatus =
  | { state: "running"; progress: JobProgress | null }
  | { state: "completed"; result: unknown }
  | { state: "failed" };

/** Null when there is no such job, or when it belongs to someone else. */
export async function getJobStatus(
  job: Pick<JobDefinition, "lane">,
  id: string,
  owner: string,
): Promise<JobStatus | null> {
  const local = localJobs.get(id);
  if (local) return local.owner === owner ? local.status : null;

  const queue = getQueue(job.lane);
  if (!queue) return null;
  // State first: a job that ends in between must not look done without a result.
  const state = await within(queue.getJobState(id), ADD_TIMEOUT_MS);
  const queued = await within(
    Job.fromId<{ owner?: string }>(queue, id),
    ADD_TIMEOUT_MS,
  );
  if (!queued || queued.data.owner !== owner) return null;
  if (state === "completed") return { state, result: queued.returnvalue };
  if (state === "failed") return { state };
  const progress = queued.progress as Partial<JobProgress> | number;
  return {
    state: "running",
    progress:
      typeof progress === "object" && progress.total !== undefined
        ? (progress as JobProgress)
        : null,
  };
}

/** `enqueue` for work whose result nobody waits for. */
export async function enqueueAndForget<TInput>(
  job: JobDefinition<TInput>,
  input: TInput,
  options?: EnqueueOptions,
): Promise<void> {
  try {
    const { local } = await enqueue(job, input, options);
    local?.catch(() => undefined);
  } catch (err) {
    logger.error({ err, job: job.name }, "could not start job");
  }
}
