"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { runInBrowser, runsInBrowser, stopInBrowser } from "@/lib/code-runner";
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
const PAUSE_MS = 600;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

/** "Run": in the browser where that works, otherwise on the server. */
export function useCodeRun(exercise: OpenedExercise) {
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
    async (
      language: Language,
      code: string,
      input: string | undefined,
      say: (ahead: number | null) => boolean,
    ): Promise<CodeResult | null> => {
      const { id } = exercise;
      // Forgotten after a restart of the runner: then once more from the start.
      for (let tries = 0; tries < 2; tries++) {
        const { runId } = await start.mutateAsync({
          id,
          language,
          code,
          ...(input !== undefined && { input }),
        });
        for (;;) {
          const answer = await utils.exercises.runState.fetch(
            { runId },
            { staleTime: 0 },
          );
          if (!answer) break;
          if (answer.state === "DONE") return answer.result;
          if (!say(answer.state === "WAITING" ? answer.ahead : null))
            return null;
          await pause(PAUSE_MS);
        }
      }
      throw new Error(AWAY);
    },
    [exercise, start, utils],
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
          const { examples, limits } = exercise;
          result = await runInBrowser(
            toCodeRun(
              exercise,
              language,
              code,
              limits[language] ?? limitsFor(language),
              isOwn ? [{ id: "own", input }] : examples,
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
