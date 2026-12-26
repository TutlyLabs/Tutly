"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { runInBrowser, runsInBrowser, stopInBrowser } from "@/lib/code-runner";
import { runOnServer } from "@/lib/code-runner/server";
import { api, type RouterOutputs } from "@/trpc/react";
import { InputProblem, toCodeRun } from "@tutly/utils/code-functions";
import type { CodeResult, Language } from "@tutly/utils/code-run";
import { limitsFor } from "@tutly/utils/code-run";

export type OpenedExercise = RouterOutputs["exercises"]["open"];

export type Run =
  | { state: "none" }
  | { state: "waiting"; ahead: number | null; isOwn: boolean }
  | { state: "done"; result: CodeResult; language: Language; isOwn: boolean }
  | { state: "failed"; message: string; isOwn: boolean };

const AWAY = "Your code could not be run. Try again in a minute.";
const messageOf = (error: unknown) => {
  const code = (error as { data?: { code?: string } } | null)?.data?.code;
  // Only these are written for people.
  return error instanceof Error &&
    ["BAD_REQUEST", "SERVICE_UNAVAILABLE", "TOO_MANY_REQUESTS"].includes(
      code ?? "",
    )
    ? error.message
    : AWAY;
};

/** Tries an exercise out before it is published. Nothing is stored. */
export interface Preview {
  run: (
    language: Language,
    code: string,
    options: {
      /** With the hidden ones, as handing in does. */
      all?: boolean;
      input?: string;
      say: (ahead: number | null) => boolean;
    },
  ) => Promise<CodeResult | null>;
  tests: { isHidden: boolean; points: number; hint: string | null }[];
}

/** "Run": in the browser where that works, otherwise on the server. */
export function useCodeRun(exercise: OpenedExercise, preview?: Preview) {
  const [run, setRun] = useState<Run>({ state: "none" });
  const start = api.exercises.run.useMutation({
    // The result says it.
    onError: () => undefined,
  });
  const utils = api.useUtils();
  /** The run that counts. One that is not it any more says nothing. */
  const current = useRef(0);

  useEffect(
    () => () => {
      current.current++;
    },
    [],
  );

  const onServer = useCallback(
    (
      language: Language,
      code: string,
      input: string | undefined,
      say: (ahead: number | null) => boolean,
    ) =>
      preview
        ? preview.run(language, code, { input, say })
        : runOnServer({
            say,
            start: () =>
              start.mutateAsync({
                id: exercise.id,
                language,
                code,
                ...(input !== undefined && { input }),
              }),
            read: (runId) =>
              utils.exercises.runState.fetch({ runId }, { staleTime: 0 }),
          }),
    [exercise, preview, start, utils],
  );

  const execute = useCallback(
    async (language: Language, code: string, input?: string) => {
      const number = ++current.current;
      const isOwn = input !== undefined;
      const isCurrent = () => current.current === number;
      const say = (ahead: number | null) => {
        if (isCurrent()) setRun({ state: "waiting", ahead, isOwn });
        return isCurrent();
      };
      say(null);
      try {
        let result: CodeResult | null = null;
        if (runsInBrowser(language)) {
          const { examples, limits, results } = exercise;
          // Without results the code only runs, nothing is compared.
          const toRun =
            results === "none"
              ? examples.map(({ id, input }) => ({ id, input }))
              : examples;
          result = await runInBrowser(
            toCodeRun(
              exercise,
              language,
              code,
              limits[language] ?? limitsFor(language),
              isOwn ? [{ id: "own", input }] : toRun,
            ),
          );
        }
        if (!isCurrent()) return;
        result ??= await onServer(language, code, input, say);
        if (!isCurrent() || !result) return;
        setRun(
          result.status === "RUNNER_ERROR"
            ? { state: "failed", message: AWAY, isOwn }
            : { state: "done", result, language, isOwn },
        );
      } catch (error) {
        if (!isCurrent()) return;
        const message =
          error instanceof InputProblem ? error.message : messageOf(error);
        setRun({ state: "failed", message, isOwn });
      }
    },
    [exercise, onServer],
  );

  const stop = useCallback(() => {
    current.current++;
    void stopInBrowser();
    setRun({ state: "none" });
  }, []);

  return { run, execute, stop };
}
