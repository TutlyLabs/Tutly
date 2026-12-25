import cronParser from "cron-parser";

import type { JobDefinition } from "./define";
import { enqueueAndForget } from "./enqueue";

/** setTimeout cannot wait longer than this. */
const MAX_WAIT_MS = 2 ** 31 - 1;

export function nextRun(
  { pattern, timezone }: NonNullable<JobDefinition["repeat"]>,
  after: Date,
): Date {
  return cronParser
    .parseExpression(pattern, { currentDate: after, tz: timezone })
    .next()
    .toDate();
}

/**
 * Starts repeating jobs from timers in this process, for servers without
 * Redis. With several of them each one fires, which jobs must tolerate anyway.
 */
export function startLocalSchedule(jobs: readonly JobDefinition[]) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const wait = (job: JobDefinition, until: Date) => {
    const ms = until.getTime() - Date.now();
    const timer = setTimeout(
      () => {
        if (ms > MAX_WAIT_MS) return wait(job, until);
        void enqueueAndForget(job, {}, { key: until.toISOString() });
        wait(job, nextRun(job.repeat!, until));
      },
      Math.min(ms, MAX_WAIT_MS),
    );
    timer.unref();
    timers.set(job.name, timer);
  };

  for (const job of jobs) {
    if (job.repeat) wait(job, nextRun(job.repeat, new Date()));
  }
  return () => timers.forEach((timer) => clearTimeout(timer));
}
