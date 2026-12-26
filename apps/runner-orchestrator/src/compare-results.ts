import type { RunOutcome } from "./report.js";

interface Result {
  title: string;
  passed: boolean;
}

/** A finished run as the database has it. */
export interface StoredRun {
  status: string;
  outputSummary: unknown;
}

export interface Comparison {
  isSame: boolean;
  before: string;
  now: string;
  /** How many tests changed, without their names. */
  nowPass: number;
  nowFail: number;
  missing: number;
  added: number;
}

const count = (results: Result[], status: string) =>
  results.length === 0
    ? status
    : `${results.filter(({ passed }) => passed).length} of ${results.length}`;

const resultsOf = (summary: unknown): Result[] =>
  (summary as { results?: Result[] } | null)?.results ?? [];

export function compareResults(
  stored: StoredRun,
  outcome: RunOutcome,
): Comparison {
  const before = resultsOf(stored.outputSummary);
  const report = outcome.kind === "completed" ? outcome.report : null;
  const now: Result[] = report?.results ?? [];
  const status = report?.status ?? outcome.kind;

  // Two tests may have the same title, so each one is matched once.
  const left = [...now];
  const change = { nowPass: 0, nowFail: 0, missing: 0 };
  for (const old of before) {
    const sameTitle = left.filter(({ title }) => title === old.title);
    const match =
      sameTitle.find(({ passed }) => passed === old.passed) ?? sameTitle[0];
    if (!match) {
      change.missing += 1;
      continue;
    }
    left.splice(left.indexOf(match), 1);
    if (match.passed && !old.passed) change.nowPass += 1;
    if (!match.passed && old.passed) change.nowFail += 1;
  }
  return {
    ...change,
    added: left.length,
    isSame:
      stored.status === status &&
      left.length === 0 &&
      Object.values(change).every((n) => n === 0),
    before: count(before, stored.status),
    now: count(now, status),
  };
}
