import type { Project } from "./projects.js";
import type { MappedReport, MappedTest } from "./report.js";
import { countTests } from "./projects.js";

type SandpackTest = {
  name: string;
  blocks?: string[];
  status: "pass" | "fail" | "idle" | "running";
  path?: string;
  errors?: Array<{
    message?: string;
    name?: string;
    matcherResult?: unknown;
    mappedErrors?: Array<{ fileName?: string; _originalScriptCode?: unknown }>;
  }>;
  duration?: number;
};

type SandpackFileError = {
  path: string;
  error: {
    message?: string;
    name?: string;
  };
};

export type DriverOutcome = {
  ok: boolean;
  testsByPath?: Record<string, SandpackTest[]>;
  fileErrors?: SandpackFileError[];
  timedOut?: boolean;
  bootError?: string;
  error?: string;
  noTestsInManifest?: boolean;
  consoleLog?: string[];
  pageErrors?: string[];
  /** The test tools did not behave as they should. */
  isTampered?: boolean;
};

type Visibility = MappedTest["visibility"];

/** Enough to understand an error, and not a way to fill the database. */
const MAX_ERROR = 10_000;

const HIDDEN_PREFIX = "__hidden__";

/** The web app has the last word, it knows how a file was hidden. */
function visibilityFor(path: string): Visibility {
  const norm = path.startsWith("/") ? path.slice(1) : path;
  return norm.startsWith(HIDDEN_PREFIX) ? "HIDDEN" : "VISIBLE";
}

function formatTitle(
  path: string,
  blocks: string[] | undefined,
  name: string,
): string {
  const trail = [...(blocks ?? []), name].filter(Boolean).join(" > ");
  return `${path} > ${trail}`;
}

function formatError(test: SandpackTest): string | undefined {
  if (!test.errors || test.errors.length === 0) return undefined;
  return test.errors
    .map((e) => e.message ?? e.name ?? "test failed")
    .join("\n\n")
    .slice(0, MAX_ERROR);
}

export function mapDriverOutcome(
  outcome: DriverOutcome,
  visibility?: Visibility,
): MappedReport {
  if (!outcome.ok) {
    return {
      status: "ERROR",
      results: [],
      errorMessage:
        outcome.error ??
        outcome.bootError ??
        (outcome.pageErrors?.[0]
          ? `page error: ${outcome.pageErrors[0]}`
          : "browser runner crashed"),
      raw: outcome,
    };
  }

  if (outcome.bootError) {
    return {
      status: "ERROR",
      results: [],
      errorMessage: `sandbox boot failed: ${outcome.bootError}`,
      raw: outcome,
    };
  }

  if (outcome.timedOut) {
    return {
      status: "ERROR",
      results: [],
      errorMessage: "test run did not complete within in-page timeout",
      raw: outcome,
    };
  }

  const results: MappedTest[] = [];
  for (const [path, tests] of Object.entries(outcome.testsByPath ?? {})) {
    for (const t of tests) {
      results.push({
        title: formatTitle(path, t.blocks, t.name),
        file: path,
        visibility: visibility ?? visibilityFor(path),
        passed: t.status === "pass",
        durationMs:
          typeof t.duration === "number" ? Math.round(t.duration) : undefined,
        error: t.status === "pass" ? undefined : formatError(t),
      });
    }
  }

  for (const fe of outcome.fileErrors ?? []) {
    results.push({
      title: `${fe.path} > <compile error>`,
      file: fe.path,
      visibility: visibility ?? visibilityFor(fe.path),
      passed: false,
      error: fe.error.message ?? fe.error.name ?? "file failed to compile",
    });
  }

  const total = results.length;
  const passed = results.filter((r) => r.passed).length;

  if (total === 0) {
    if (outcome.noTestsInManifest) {
      return {
        status: "PASSED",
        results: [],
        errorMessage: undefined,
        raw: outcome,
      };
    }
    return {
      status: "ERROR",
      results: [],
      errorMessage: "no tests reported by the bundler",
      raw: outcome,
    };
  }

  return {
    status: passed === total ? "PASSED" : "FAILED",
    results,
    errorMessage: undefined,
    raw: outcome,
  };
}

const NOT_COUNTED =
  "This result is not counted: the test tools did not work as expected in this run. It can happen in a project that is broken in an unusual way.";

/**
 * Both answers as one report. When the hidden tests could not be run, they
 * count as failed, because the work itself can be the reason.
 */
export function mergeReports(
  visible: MappedReport,
  hidden: { outcome: DriverOutcome; project: Project },
): MappedReport {
  const { outcome, project } = hidden;
  const report = mapDriverOutcome(outcome, "HIDDEN");
  const results =
    report.status !== "ERROR"
      ? report.results.map((result) =>
          outcome.isTampered
            ? { ...result, passed: false, error: NOT_COUNTED }
            : result,
        )
      : Array.from(
          { length: countTests(project) },
          (_, n): MappedTest => ({
            title: `Hidden test ${n + 1}`,
            file: "/__hidden__",
            visibility: "HIDDEN",
            passed: false,
            error: report.errorMessage?.slice(0, MAX_ERROR),
          }),
        );
  const all = [...visible.results, ...results];
  return {
    status: all.every(({ passed }) => passed) ? "PASSED" : "FAILED",
    results: all,
    raw: { visible: visible.raw, hidden: outcome },
  };
}
