import type {
  CodeResult,
  CodeRun,
  ProgramRun,
  ProgramTest,
  RunOutcome,
  SqlRun,
  SqlTable,
  SqlTest,
  TestResult,
} from "@tutly/utils/code-run";
import {
  judge,
  judgeTable,
  MAX_SLOW_TESTS,
  SHOWN_OUTPUT_KB,
  splitAnswer,
} from "@tutly/utils/code-run";

import type { Box, ProgramLimits, ProgramResult } from "./box.js";
import type { Toolchain } from "./toolchains.js";
import { withBox } from "./pool.js";
import { notesIn, placeIn, TOOLCHAINS } from "./toolchains.js";

const KB = 1024;
const BUILD_LIMITS: ProgramLimits = {
  cpuMs: 20_000,
  memoryKb: 512 * KB,
  outputBytes: 256 * KB,
};
const SHOWN_ERROR = 8 * KB;
/** Nobody may hold up the others for longer with all of their tests. */
const MAX_TESTS_MS = 90_000;

/** Our folders and the inside of Node mean nothing to a student. */
const withoutOurs = (text: string) =>
  text
    .replaceAll("/work/", "")
    .replace(/^\s+at .*\bnode:.*\n?/gm, "")
    .replace(/^Node\.js v[\d.]+$/m, "");

const cut = (text: string, most: number) => ({
  text: text.length > most ? text.slice(0, most) : text,
  isCut: text.length > most,
});

const LIMIT_OUTCOMES = {
  time: "TOO_SLOW",
  memory: "TOO_MUCH_MEMORY",
  output: "TOO_MUCH_OUTPUT",
} as const satisfies Record<string, RunOutcome>;

function howItEnded(
  { reason, exitCode, stderr }: ProgramResult,
  { outOfMemory }: Toolchain,
): RunOutcome | null {
  if (reason) return LIMIT_OUTCOMES[reason];
  if (exitCode === 0) return null;
  return outOfMemory?.test(stderr) ? "TOO_MUCH_MEMORY" : "CRASHED";
}

const measured = ({ cpuMs, memoryKb }: ProgramResult) => ({
  timeMs: cpuMs,
  memoryKb,
});

function failure(
  language: CodeRun["language"],
  toolchain: Toolchain,
  { exitCode, signal, stderr }: ProgramResult,
) {
  const said = withoutOurs(stderr).trim();
  // As a shell counts: 139 when the system ended it for using foreign memory.
  const code = signal ? 128 + signal : exitCode;
  return {
    ...(said && { stderr: cut(said, SHOWN_ERROR).text }),
    ...(code > 0 && { exitCode: code }),
    place: placeIn(toolchain, language, stderr),
  };
}

function programResult(
  run: ProgramRun,
  test: ProgramTest,
  toolchain: Toolchain,
  result: ProgramResult,
): TestResult {
  const ended = howItEnded(result, toolchain);
  const verdict =
    test.expected === undefined
      ? null
      : judge(result.stdout, test.expected, run.compare);
  const outcome =
    ended ?? (verdict ? (verdict.isRight ? "PASSED" : "WRONG_OUTPUT") : "RAN");
  const short = { id: test.id, outcome, ...measured(result) };
  if (test.isHidden) return short;

  const { answer, printed } = splitAnswer(result.stdout);
  const most = verdict ? SHOWN_OUTPUT_KB * KB : Infinity;
  const shown = cut(answer, most);
  const aside = printed ? cut(printed, SHOWN_OUTPUT_KB * KB) : null;
  return {
    ...short,
    stdout: shown.text,
    ...(aside && { printed: aside.text }),
    ...((shown.isCut || aside?.isCut) && { isCut: true }),
    ...(outcome === "WRONG_OUTPUT" && { difference: verdict?.difference }),
    ...(ended
      ? failure(run.language, toolchain, result)
      : result.stderr && { stderr: cut(result.stderr, SHOWN_ERROR).text }),
  };
}

/** What `runtime/code/query.mjs` answers. */
type QueryAnswer =
  | { table: SqlTable | null }
  | { error: string; line?: number; isSetup?: boolean };

function sqlResult(
  run: SqlRun,
  test: SqlTest,
  toolchain: Toolchain,
  result: ProgramResult,
): TestResult {
  const ended = howItEnded(result, toolchain);
  const answer: QueryAnswer | null = ended
    ? null
    : (JSON.parse(result.stdout) as QueryAnswer);
  if (answer && "error" in answer && answer.isSetup) {
    throw new Error(`the tables could not be made: ${answer.error}`);
  }
  const table = answer && "table" in answer ? answer.table : null;
  const compare = () =>
    judgeTable(table ?? { columns: [], rows: [] }, test.expected!, run.compare)
      ? "PASSED"
      : "WRONG_OUTPUT";
  const outcome =
    ended ??
    (answer && "error" in answer
      ? "CRASHED"
      : test.expected
        ? compare()
        : "RAN");
  const short = { id: test.id, outcome, ...measured(result) };
  if (test.isHidden) return short;
  return {
    ...short,
    ...(table && { table }),
    ...(answer &&
      "error" in answer && {
        stderr: answer.error,
        ...(answer.line && {
          place: { file: "query.sql", line: answer.line },
        }),
      }),
    ...(ended && failure("sql", toolchain, result)),
  };
}

async function runTests(box: Box, run: CodeRun): Promise<TestResult[]> {
  const toolchain = TOOLCHAINS[run.language];
  const limits: ProgramLimits = {
    cpuMs: run.limits.timeMs,
    memoryKb: (run.limits.memoryMb + toolchain.ownMemoryMb) * KB,
    outputBytes: run.limits.outputKb * KB,
  };
  const start = (input: string) =>
    box.run("runner", toolchain.run(run.limits), input, limits);

  const results: TestResult[] = [];
  const end = Date.now() + MAX_TESTS_MS;
  let slow = 0;
  let isEndless = false;
  for (const test of run.tests) {
    if (isEndless || slow >= MAX_SLOW_TESTS || Date.now() > end) {
      results.push({ id: test.id, outcome: "NOT_RUN" });
      continue;
    }
    const result =
      run.language === "sql"
        ? sqlResult(
            run,
            test as SqlTest,
            toolchain,
            await start(
              JSON.stringify({
                setup: (test as SqlTest).setup,
                query: run.files["query.sql"] ?? "",
                readWith: (test as SqlTest).readWith,
              }),
            ),
          )
        : programResult(
            run,
            test as ProgramTest,
            toolchain,
            await start((test as ProgramTest).stdin),
          );
    if (result.outcome === "TOO_SLOW") {
      slow += 1;
      // Busy to the end in the very first test: a loop that never ends. It
      // would hold up everybody else in each of the others, too.
      isEndless ||=
        results.length === 0 && (result.timeMs ?? 0) >= limits.cpuMs;
    }
    results.push(result);
  }
  return results;
}

async function build(
  box: Box,
  { image: _image, build: command }: Toolchain,
  files: Record<string, string>,
): Promise<Pick<CodeResult, "compile"> & { isBuilt: boolean }> {
  if (!command) return { isBuilt: true };
  const { exitCode, reason, stdout, stderr } = await box.run(
    "builder",
    command(Object.keys(files), Object.values(files).join("\n")),
    "",
    BUILD_LIMITS,
  );
  const output = withoutOurs(`${stderr}${stdout}`).trim();
  const said =
    reason === "time"
      ? "The compiler took too long."
      : reason === "memory"
        ? "The compiler needed too much memory."
        : output;
  return {
    isBuilt: exitCode === 0 && !reason,
    ...(said && {
      compile: { output: cut(said, SHOWN_ERROR).text, notes: notesIn(output) },
    }),
  };
}

/** Builds once and runs all tests, each in a new process and an empty folder. */
export async function runCode(run: CodeRun): Promise<CodeResult> {
  const toolchain = TOOLCHAINS[run.language];
  return withBox(toolchain.image, async (box) => {
    for (const [name, text] of Object.entries(run.files)) {
      box.writeFile(name, text);
    }
    const { isBuilt, compile } = await build(box, toolchain, run.files);
    if (!isBuilt) return { status: "DID_NOT_COMPILE", compile, results: [] };
    return { status: "DONE", compile, results: await runTests(box, run) };
  });
}
