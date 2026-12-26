"use client";

import { useCallback, useEffect, useState } from "react";

import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { api, type RouterOutputs } from "@/trpc/react";
import type { Language } from "@tutly/utils/code-run";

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
      refetchInterval: (query) =>
        isOpen(query.state.data?.state) ? ASK_MS : false,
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
        keys.done(input);
        setAttemptId(made.id);
        setFreshId(made.id);
        return made;
      } catch (error) {
        const code = (error as { data?: { code?: string } }).data?.code;
        setProblem(
          error instanceof Error &&
            (code === "BAD_REQUEST" || code === "TOO_MANY_REQUESTS")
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
