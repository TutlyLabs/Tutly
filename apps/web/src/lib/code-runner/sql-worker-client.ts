import type { CodeResult, SqlRun } from "@tutly/utils/code-run";

import type { NamedTable } from "./sql";

export type SqlJob = { run: SqlRun } | { setup: string };

const LOADING_MS = 20_000;

let worker: Worker | null = null;
let last: Promise<unknown> = Promise.resolve();
let giveUp: (() => void) | null = null;

function ask<T>(job: SqlJob, workMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    const current = (worker ??= new Worker(
      new URL("./sql.worker.ts", import.meta.url),
      { type: "module" },
    ));
    const end = (answer: T | null) => {
      clearTimeout(timer);
      giveUp = null;
      if (answer === null) {
        current.terminate();
        if (worker === current) worker = null;
      }
      resolve(answer);
    };
    const timer = setTimeout(() => end(null), LOADING_MS + workMs);
    giveUp = () => end(null);
    current.onmessage = ({ data }: MessageEvent<T>) => end(data);
    current.onerror = () => end(null);
    current.postMessage(job);
  });
}

/** One after another, because an answer does not say what it answers. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = last.then(work, work);
  last = next.catch(() => undefined);
  return next;
}

/** `null`: it took too long, or this browser cannot. */
export const runSqlHere = (run: SqlRun) =>
  inTurn(() => ask<CodeResult>({ run }, run.limits.timeMs * run.tests.length));

export const readTables = (setup: string) =>
  inTurn(() => ask<NamedTable[]>({ setup }, 0)).catch(() => null);

export const stopSql = () => giveUp?.();
