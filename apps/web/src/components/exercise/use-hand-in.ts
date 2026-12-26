"use client";

import { useCallback, useEffect, useState } from "react";

import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { api, type RouterOutputs } from "@/trpc/react";
import type { Language } from "@tutly/utils/code-run";

import type { Preview } from "./use-code-run";

export type HandIn = RouterOutputs["exercises"]["attempt"];

const ASK_MS = 1500;
const isOpen = (state: string | undefined) =>
  state === "WAITING" || state === "CHECKING";

/** Hands in, and follows one hand-in until all its tests have an answer. */
export function useHandIn(exerciseId: string) {
  const utils = api.useUtils();
  const keys = useIdempotencyKey();
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** Handed in just now, not opened from the list. */
  const [freshId, setFreshId] = useState<string | null>(null);
  const send = api.exercises.handIn.useMutation({
    // The result says it.
    onError: () => undefined,
  });
  const attempt = api.exercises.attempt.useQuery(
    { attemptId: attemptId ?? "" },
    {
      enabled: attemptId !== null,
      // Also after a look that failed, otherwise the page would wait forever.
      refetchInterval: ({ state: { data } }) =>
        !data || isOpen(data.state) ? ASK_MS : false,
    },
  );

  const state = attempt.data?.state;
  useEffect(() => {
    if (state && !isOpen(state)) {
      void utils.exercises.open.invalidate({ id: exerciseId });
      void utils.exercises.around.invalidate({ id: exerciseId });
    }
  }, [state, exerciseId, utils]);

  const handIn = useCallback(
    async (language: Language, code: string) => {
      setProblem(null);
      const input = { id: exerciseId, language, code };
      try {
        const made = await send.mutateAsync({
          ...input,
          idempotencyKey: keys.keyFor(input),
        });
        keys.done();
        setAttemptId(made.id);
        setFreshId(made.id);
        return made;
      } catch (error) {
        const code = (error as { data?: { code?: string } }).data?.code;
        setProblem(
          error instanceof Error &&
            ["BAD_REQUEST", "TOO_MANY_REQUESTS", "FORBIDDEN"].includes(
              code ?? "",
            )
            ? error.message
            : "Not handed in. Try again.",
        );
        return null;
      }
    },
    [exerciseId, keys, send],
  );

  return {
    handIn,
    problem,
    /** The hand-in on the page: a new one, or one from the list. */
    attempt: attemptId ? (attempt.data ?? null) : null,
    show: (id: string) => {
      setProblem(null);
      setAttemptId(id);
    },
    isFresh: attemptId !== null && attemptId === freshId,
    isBusy: send.isPending || (attemptId !== null && isOpen(state)),
    isWaiting: attemptId !== null && (state === undefined || isOpen(state)),
  };
}

type HandInState = ReturnType<typeof useHandIn>;

/** Handing in while trying an exercise out: all tests, nothing stored. */
export function usePreviewHandIn(preview: Preview | undefined): HandInState {
  const [attempt, setAttempt] = useState<HandIn | null>(null);
  const [isWaiting, setIsWaiting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const handIn = async (language: Language, code: string) => {
    if (!preview) return null;
    setProblem(null);
    setIsWaiting(true);
    const result = await preview
      .run(language, code, { all: true, say: () => true })
      .catch(() => null);
    setIsWaiting(false);
    if (!result || result.status === "RUNNER_ERROR") {
      setProblem("The tests did not run. Try again in a minute.");
      return null;
    }
    const byId = new Map(result.results.map((test) => [test.id, test]));
    const tests = preview.tests.map(({ isHidden, points, hint }, index) => {
      const id = String(index);
      const { outcome = "NOT_RUN", timeMs, ...details } = byId.get(id) ?? {};
      return {
        id,
        number: index + 1,
        isHidden,
        outcome,
        points,
        timeMs: timeMs ?? null,
        details: isHidden ? null : details,
        hint: isHidden && outcome !== "PASSED" ? hint : null,
      };
    });
    const passed = tests.filter(({ outcome }) => outcome === "PASSED");
    const sum = (list: typeof tests) =>
      list.reduce((total, { points }) => total + points, 0);
    const made = {
      id: "preview",
      number: (attempt?.number ?? 0) + 1,
      handedInAt: new Date(),
      state: "DONE" as const,
      result: {
        passed: passed.length,
        total: tests.length,
        score: sum(passed),
        maxScore: sum(tests),
      },
      language,
      code,
      compile: result.compile ?? null,
      tests,
      ahead: null,
    };
    setAttempt(made);
    return made;
  };

  return {
    handIn,
    problem,
    attempt,
    show: () => undefined,
    isFresh: true,
    isBusy: isWaiting,
    isWaiting,
  };
}
