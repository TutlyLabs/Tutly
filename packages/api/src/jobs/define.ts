import type { z } from "zod";

import type { Db } from "@tutly/db";

/**
 * Jobs in one lane share a worker.
 * - `default`: short work that mostly waits for the database.
 * - `bulk`: long or CPU-heavy work, one at a time per process.
 * - `email`: kept under the provider's limit of two requests per second.
 */
export type JobLane = "default" | "bulk" | "email";

export interface JobProgress {
  done: number;
  total: number;
}

export interface JobContext {
  db: Db;
  jobId: string;
  /** Starts at 1. */
  attempt: number;
  reportProgress: (progress: JobProgress) => Promise<void>;
}

export interface JobDefinition<TInput = unknown, TResult = unknown> {
  name: string;
  lane: JobLane;
  input: z.ZodType<TInput>;
  /**
   * May run more than once for the same input: after an error, or when a
   * process stops half way. Make every write safe to repeat.
   */
  run(input: TInput, context: JobContext): Promise<TResult>;
  attempts: number;
  /** Before the second attempt; doubles each time. */
  backoffMs: number;
  /** Encrypts the input while it is stored. For passwords, links and tokens. */
  sensitive: boolean;
  /** Starts the job on a schedule with an empty input. */
  repeat?: { pattern: string; timezone: string };
}

type WithDefault = "lane" | "attempts" | "backoffMs" | "sensitive";

export function defineJob<TInput, TResult>(
  job: Omit<JobDefinition<TInput, TResult>, WithDefault> &
    Partial<Pick<JobDefinition<TInput, TResult>, WithDefault>>,
): JobDefinition<TInput, TResult> {
  return {
    lane: "default",
    attempts: 5,
    backoffMs: 10_000,
    sensitive: false,
    ...job,
  };
}

/** Throw when trying again cannot help. */
export class PermanentJobError extends Error {
  override name = "PermanentJobError";
}
