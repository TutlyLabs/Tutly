// Shape both runners normalize to, so job.ts stays mode-agnostic.

export type MappedTest = {
  testCaseId?: string;
  title: string;
  /** The server decides from this whether students may see the result. */
  file: string;
  visibility: "VISIBLE" | "HIDDEN";
  passed: boolean;
  durationMs?: number;
  error?: string;
};

export type MappedReport = {
  status: "PASSED" | "FAILED" | "ERROR";
  results: MappedTest[];
  errorMessage?: string;
  raw: unknown;
};

export type RunOutcome =
  | { kind: "completed"; report: MappedReport; stderrTail: string }
  | { kind: "timeout"; stderrTail: string }
  | { kind: "oom"; stderrTail: string }
  | { kind: "spawn-failed"; error: string };
