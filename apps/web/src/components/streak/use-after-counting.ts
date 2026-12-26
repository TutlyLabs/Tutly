"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

/** Calls that may change what a student has earned. The server decides. */
const COUNTING = new Set([
  "engagement.classOpen",
  "notes.updateNote",
  "planner.focusOpen",
  "submissions.createSubmission",
  "submissions.submitExternalLink",
  "submissions.submitWorkspace",
]);
/** The server works it out after it has answered. */
const SETTLE_MS = 2_000;

/** Runs a moment after something that may count, for as long as it is on. */
export function useAfterCounting(isOn: boolean, run: () => void) {
  const queryClient = useQueryClient();
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    if (!isOn) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = queryClient.getMutationCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") return;
      const [path] = (event.mutation.options.mutationKey ?? []) as string[][];
      if (!path || !COUNTING.has(path.join("."))) return;
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), SETTLE_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [isOn, queryClient]);
}
