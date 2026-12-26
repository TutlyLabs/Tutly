"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  type Explained,
  marksOf,
  ownFile,
} from "@/components/exercise/explain";
import { runInBrowser, runsInBrowser } from "@/lib/code-runner";
import { runOnServer } from "@/lib/code-runner/server";
import { api } from "@/trpc/react";
import { InputProblem, toCodeRun } from "@tutly/utils/code-functions";
import {
  type CodeResult,
  type Language,
  limitsFor,
} from "@tutly/utils/code-run";

import {
  type Answer,
  type Form,
  readInput,
  type RowState,
  rowState,
  stampOf,
  toExercise,
} from "./form";

/** Long enough to finish a word, short enough not to wait for it. */
const PAUSE_MS = 900;

interface TestToTry {
  input: string;
  expected?: string | { columns: string[]; rows: (string | number | null)[][] };
}

/** Runs code against tests that are not stored yet. */
export function useTryOut(form: Form) {
  const start = api.exercises.tryOut.useMutation({
    onError: () => undefined,
  });
  const utils = api.useUtils();
  return useCallback(
    async (
      language: Language,
      code: string,
      tests: TestToTry[],
      say: (ahead: number | null) => boolean = () => true,
    ): Promise<CodeResult | null> => {
      const exercise = toExercise(form);
      if (runsInBrowser(language)) {
        const result = await runInBrowser(
          toCodeRun(
            {
              kind: exercise.kind,
              signature: exercise.signature ?? null,
              compare: exercise.compare ?? { by: "lines" },
              readWith: exercise.readWith ?? null,
            },
            language,
            code,
            limitsFor(language, { seconds: form.seconds }),
            tests.map((test, index) => ({ id: String(index), ...test })),
          ),
        );
        if (result) return result;
      }
      return runOnServer({
        say,
        start: () =>
          start.mutateAsync({
            courseId: form.courseId,
            exercise,
            language,
            code,
            fillIn: tests.every(({ expected }) => expected === undefined),
            tests: tests.map(({ input, expected = "" }) => ({
              input,
              expected,
              isHidden: false,
              points: 0,
            })),
          }),
        read: (runId) =>
          utils.exercises.runState.fetch({ runId }, { staleTime: 0 }),
      });
    },
    [form, start, utils],
  );
}

export interface SolutionState {
  isRunning: boolean;
  /** The slowest test. */
  timeMs: number | null;
  marks: Explained[];
  /** It does not start, or could not be run. */
  problem: string | null;
}

/** Keeps the output of every test as the solution gives it. */
export function useSolution(form: Form, stored: Form | null) {
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [failed, setFailed] = useState<{
    stamp: string;
    problem: string;
    marks: Explained[];
  } | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const tryOut = useTryOut(form);
  const current = useRef(0);

  const stamp = stampOf(form);
  const storedStamp = useMemo(() => stored && stampOf(stored), [stored]);
  const storedInputs = useMemo(
    () => new Map(stored?.tests.map((row) => [row.id, row])),
    [stored],
  );
  const states: RowState[] = form.tests.map((row) => {
    const before = row.id ? storedInputs.get(row.id) : undefined;
    const isStored =
      stamp === storedStamp &&
      before?.input === row.input &&
      before.expected === row.expected;
    return rowState(form, row, answers[row.key], isStored);
  });
  const isFailed = failed?.stamp === stamp;

  const open = form.tests.filter((_, index) => states[index]?.kind === "open");
  const openKey = isFailed
    ? ""
    : JSON.stringify([stamp, open.map(({ key, input }) => [key, input])]);
  const hasWork = open.length > 0 && !isFailed && form.solution.trim() !== "";
  const latest = useRef({ open, tryOut, form, stamp });
  useEffect(() => {
    latest.current = { open, tryOut, form, stamp };
  });

  useEffect(() => {
    if (!hasWork) return;
    const number = ++current.current;
    const isCurrent = () => current.current === number;
    const timer = setTimeout(async () => {
      const { open, tryOut, form, stamp } = latest.current;
      const inputs = open.map(({ input }) => {
        const read = readInput(form, input);
        return "input" in read ? read.input : input;
      });
      setIsRunning(true);
      try {
        const result = await tryOut(
          form.language,
          form.solution,
          inputs.map((input) => ({ input })),
          isCurrent,
        );
        if (!isCurrent() || !result) return;
        if (result.status !== "DONE") {
          const file = ownFile(form.kind, form.language);
          const marks = marksOf(form.language, file, result);
          const [first] = marks;
          setFailed({
            stamp,
            marks,
            problem:
              result.status === "RUNNER_ERROR"
                ? "Your solution could not be run. Try again in a minute."
                : first
                  ? `It does not start yet. Line ${first.line}: ${first.short}.`
                  : `It does not start yet. ${result.compile?.output.split("\n")[0] ?? ""}`,
          });
          return;
        }
        setFailed(null);
        setAnswers((before) => ({
          ...before,
          ...Object.fromEntries(
            open.flatMap(({ key }, index) => {
              const answer = result.results[index];
              return answer
                ? [[key, { stamp, input: inputs[index]!, result: answer }]]
                : [];
            }),
          ),
        }));
      } catch (error) {
        if (!isCurrent()) return;
        setFailed({
          stamp,
          marks: [],
          problem:
            error instanceof InputProblem
              ? error.message
              : "Your solution could not be run. Try again in a minute.",
        });
      } finally {
        if (isCurrent()) setIsRunning(false);
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      current.current++;
      setIsRunning(false);
    };
  }, [hasWork, openKey]);

  const times = form.tests.flatMap(({ key }) => {
    const answer = answers[key];
    return answer?.stamp === stamp ? (answer.result.timeMs ?? []) : [];
  });
  const crash = Object.values(answers).find(
    (answer) => answer.stamp === stamp && answer.result.outcome === "CRASHED",
  );
  const solution: SolutionState = {
    isRunning,
    timeMs: times.length > 0 ? Math.max(...times) : null,
    problem: isFailed ? failed.problem : null,
    marks: isFailed
      ? failed.marks
      : crash
        ? marksOf(form.language, ownFile(form.kind, form.language), {
            status: "DONE",
            results: [crash.result],
          })
        : [],
  };
  return {
    states,
    solution,
    tryOut,
    again: () => setFailed(null),
  };
}
