import { z } from "zod";

import type { CodeResult, RunOutcome } from "@tutly/utils/code-run";

import type { ShownResults } from "./access";
import type { StoredTest } from "./store";
import { languageSchema } from "../../schemas/exercise";

/** `trigger` of a run that a student handed in. */
export const HAND_IN = "hand-in";

const placeSchema = z.object({ line: z.number(), column: z.number() });

const outcomeSchema = z.enum([
  "PASSED",
  "WRONG_OUTPUT",
  "TOO_SLOW",
  "TOO_MUCH_MEMORY",
  "TOO_MUCH_OUTPUT",
  "CRASHED",
  "RAN",
  "NOT_RUN",
] satisfies RunOutcome[]);

const tableSchema = z.object({
  columns: z.array(z.string()),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))),
});

const noteSchema = z.object({
  file: z.string(),
  line: z.number(),
  column: z.number().optional(),
  message: z.string(),
  isError: z.boolean(),
});

const testResultSchema = z.object({
  id: z.string(),
  outcome: outcomeSchema,
  timeMs: z.number().optional(),
  memoryKb: z.number().optional(),
  stdout: z.string().optional(),
  printed: z.string().optional(),
  stderr: z.string().optional(),
  isCut: z.boolean().optional(),
  exitCode: z.number().optional(),
  place: z.object({ file: z.string(), line: z.number() }).optional(),
  table: tableSchema.optional(),
  difference: z
    .object({ answer: placeSchema, expected: placeSchema })
    .optional(),
});

/** What the runner posts. */
export const codeResultSchema: z.ZodType<CodeResult> = z.object({
  status: z.enum(["DONE", "DID_NOT_COMPILE", "RUNNER_ERROR"]),
  compile: z
    .object({ output: z.string(), notes: z.array(noteSchema) })
    .optional(),
  results: z.array(testResultSchema),
});

/** What `SubmissionTestRun.outputSummary` holds for a hand-in. */
const storedResultSchema = testResultSchema.extend({
  title: z.string(),
  passed: z.boolean(),
  visibility: z.enum(["VISIBLE", "HIDDEN"]),
  points: z.number(),
});
export const handInSummarySchema = z.object({
  language: languageSchema,
  code: z.string(),
  compile: z
    .object({ output: z.string(), notes: z.array(noteSchema) })
    .optional(),
  results: z.array(storedResultSchema).default([]),
});
export type HandInSummary = z.infer<typeof handInSummarySchema>;

/** Every test gets a line, also when nothing ran. */
export function toSummary(
  { language, code }: { language: HandInSummary["language"]; code: string },
  { compile, results }: CodeResult,
  tests: Pick<StoredTest, "id" | "isHidden" | "points">[],
): HandInSummary {
  const byId = new Map(results.map((result) => [result.id, result]));
  return {
    language,
    code,
    ...(compile && { compile }),
    results: tests.map(({ id, isHidden, points }, index) => {
      const result = byId.get(id) ?? { id, outcome: "NOT_RUN" as const };
      return {
        // The runner leaves these out already. A hidden test stays hidden even
        // if it ever forgets to.
        ...(isHidden
          ? {
              id,
              outcome: result.outcome,
              timeMs: result.timeMs,
              memoryKb: result.memoryKb,
            }
          : result),
        title: `Test ${index + 1}`,
        passed: result.outcome === "PASSED",
        visibility: isHidden ? "HIDDEN" : "VISIBLE",
        points,
      };
    }),
  };
}

export function countPoints(results: HandInSummary["results"]) {
  const of = (visibility: "VISIBLE" | "HIDDEN") =>
    results.filter((result) => result.visibility === visibility);
  const passed = (list: HandInSummary["results"]) =>
    list.filter((result) => result.passed);
  const pointsOf = (list: HandInSummary["results"]) =>
    list.reduce((sum, { points }) => sum + points, 0);
  return {
    visiblePassed: passed(of("VISIBLE")).length,
    visibleTotal: of("VISIBLE").length,
    hiddenPassed: passed(of("HIDDEN")).length,
    hiddenTotal: of("HIDDEN").length,
    score: pointsOf(passed(results)),
    maxScore: pointsOf(results),
  };
}

export interface ShownTest {
  id: string;
  number: number;
  isHidden: boolean;
  outcome: RunOutcome;
  points: number;
  timeMs: number | null;
  /** Only for tests that may be seen. */
  details: Pick<
    HandInSummary["results"][number],
    | "stdout"
    | "printed"
    | "stderr"
    | "isCut"
    | "exitCode"
    | "place"
    | "table"
    | "difference"
  > | null;
  /** Written by the teacher, for a hidden test that failed. */
  hint: string | null;
}

/** The tests of a hand-in as one viewer sees them. `null`: nothing at all. */
export function showTests(
  { results }: HandInSummary,
  hints: Map<string, string | null>,
  shown: ShownResults,
): ShownTest[] | null {
  if (shown === "none") return null;
  return results.flatMap((result, index) => {
    const isHidden = result.visibility === "HIDDEN";
    if (isHidden && shown === "visible") return [];
    const { id, outcome, points, timeMs } = result;
    const { stdout, printed, stderr, isCut, exitCode } = result;
    const { place, table, difference } = result;
    return [
      {
        id,
        number: index + 1,
        isHidden,
        outcome,
        points,
        timeMs: timeMs ?? null,
        details: isHidden
          ? null
          : {
              stdout,
              printed,
              stderr,
              isCut,
              exitCode,
              place,
              table,
              difference,
            },
        hint: isHidden && !result.passed ? (hints.get(id) ?? null) : null,
      },
    ];
  });
}
