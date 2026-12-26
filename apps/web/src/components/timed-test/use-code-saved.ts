import { useEffect, useRef } from "react";

import type { ExerciseHandle } from "@/components/exercise/Exercise";

/** Long enough for the server, which refuses two saves right after another. */
const BEFORE_THE_END_MS = 6_000;

/**
 * Code is saved by the exercise itself, and what is saved when the test ends
 * counts. So the last change has to arrive before anything is handed in.
 */
export function useCodeSaved(here: number, left: number) {
  const work = useRef<ExerciseHandle>(null);
  const saves = useRef(new Map<number, Promise<boolean>>());

  const settle = () => {
    if (work.current) saves.current.set(here, work.current.flush());
  };
  const latest = useRef(settle);
  useEffect(() => {
    latest.current = settle;
  });
  const isEnding = left <= BEFORE_THE_END_MS;
  useEffect(() => {
    if (isEnding) latest.current();
  }, [isEnding]);

  return {
    work,
    /** Before another question takes its place. */
    settle,
    /** The questions whose code did not arrive. */
    async unsaved(): Promise<number[]> {
      settle();
      const all = await Promise.all(
        [...saves.current].map(async ([number, save]) =>
          (await save) ? [] : [number],
        ),
      );
      return all.flat();
    },
  };
}
