import type { CodeResult, ProgramRun, TestResult } from "@tutly/utils/code-run";
import { LANGUAGES, MAX_SLOW_TESTS, judge } from "@tutly/utils/code-run";

import { JAVASCRIPT_SOURCE } from "./javascript-source";
import type { StartWorker } from "./frame";

interface Finished {
  stderr?: string;
  exitCode?: number;
  isTooMuch?: boolean;
  isSyntax?: boolean;
  place?: { file: string; line: number };
  /** It used something that only the server has. */
  elsewhere?: boolean;
}

/** A phone is slower than the server that has the last word. */
const PATIENCE = 3;
const { mainFile, functionFile } = LANGUAGES.javascript;

/** Where a file cannot even be read. Browsers only say so for a whole script. */
async function findSyntaxError(
  files: Record<string, string>,
  start: StartWorker,
): Promise<CodeResult | null> {
  const file = functionFile in files ? functionFile : mainFile;
  // Inside a function nothing runs, and a `return` at the top is allowed.
  const checked = await start({
    source: `(function (exports, require, module, __filename, __dirname) {${files[file]}\n});postMessage({ kind: "done" });`,
    input: null,
    timeoutMs: 5000,
  });
  if (checked.kind !== "broken") return null;
  const message = checked.message.replace(/^Uncaught\s+/, "");
  const lines = files[file]!.split("\n").length;
  return {
    status: "DID_NOT_COMPILE",
    compile: {
      output: message,
      notes: [
        {
          file,
          line: Math.min(Math.max(checked.line, 1), lines),
          message: message.replace(/^SyntaxError:\s*/, ""),
          isError: true,
        },
      ],
    },
    results: [],
  };
}

/** `null`: this has to run on the server. */
export async function runJavaScript(
  run: ProgramRun,
  start: StartWorker,
): Promise<CodeResult | null> {
  const syntax = await findSyntaxError(run.files, start);
  if (syntax) return syntax;

  const results: TestResult[] = [];
  let slow = 0;
  for (const { id, stdin, expected } of run.tests) {
    if (slow >= MAX_SLOW_TESTS) {
      results.push({ id, outcome: "NOT_RUN" });
      continue;
    }
    let output = "";
    const startedAt = performance.now();
    const ended = await start({
      source: JAVASCRIPT_SOURCE,
      input: {
        stdin,
        files: run.files,
        limit: run.limits.outputKb * 1024,
      },
      timeoutMs: run.limits.timeMs * PATIENCE,
      onSaid: (text) => (output += String(text)),
    });
    const timeMs = Math.round(performance.now() - startedAt);

    if (ended.kind === "timeout") {
      slow++;
      const { answer, printed } = judge(output, "");
      results.push({
        id,
        outcome: "TOO_SLOW",
        timeMs,
        stdout: answer,
        ...(printed && { printed }),
      });
      continue;
    }
    if (ended.kind !== "done") return null;
    const finished = ended.value as Finished;
    if (finished.elsewhere) return null;

    const { isRight, answer, printed, difference } = judge(
      output,
      expected ?? "",
      run.compare,
    );
    const outcome = finished.isTooMuch
      ? "TOO_MUCH_OUTPUT"
      : finished.exitCode
        ? "CRASHED"
        : expected === undefined
          ? "RAN"
          : isRight
            ? "PASSED"
            : "WRONG_OUTPUT";
    results.push({
      id,
      outcome,
      timeMs,
      stdout: answer,
      ...(printed && { printed }),
      ...(finished.stderr && { stderr: finished.stderr }),
      ...(finished.exitCode && { exitCode: finished.exitCode }),
      ...(finished.place && { place: finished.place }),
      ...(outcome === "WRONG_OUTPUT" && { difference }),
    });
  }
  return { status: "DONE", results };
}
