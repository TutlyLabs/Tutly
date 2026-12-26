import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/trpc/react";

import type { NewMark } from "./book";
import { withMarks } from "./book";
import type { Score } from "./pasted-marks";

interface Unsaved {
  score: Score | undefined;
  hasFailed: boolean;
}

/**
 * Saves marks as they are typed, one request at a time, so that a later mark
 * never loses to an earlier one. What is not saved yet stays in `unsaved`.
 */
export function useSaveMarks(courseId: string, columnId: string) {
  const utils = api.useUtils();
  const [unsaved, setUnsaved] = useState<ReadonlyMap<string, Unsaved>>(
    new Map(),
  );
  const next = useRef(new Map<string, Score | undefined>());
  const isBusy = useRef(false);

  const send = useCallback(async () => {
    if (isBusy.current) return;
    isBusy.current = true;
    while (next.current.size > 0) {
      const batch = next.current;
      next.current = new Map();
      const marks: NewMark[] = [...batch].map(([username, score]) => ({
        username,
        score,
      }));
      const isSaved = await utils.client.marks.set
        .mutate({ courseId, columnId, marks })
        .then(
          () => true,
          () => false,
        );
      if (isSaved) {
        utils.marks.book.setData(
          { courseId },
          (book) => book && withMarks(book, columnId, marks),
        );
      }
      setUnsaved((before) => {
        const after = new Map(before);
        for (const { username, score } of marks) {
          // Typed again in the meantime, so the next request has it.
          if (next.current.has(username)) continue;
          if (isSaved) after.delete(username);
          else after.set(username, { score, hasFailed: true });
        }
        return after;
      });
    }
    isBusy.current = false;
  }, [courseId, columnId, utils]);

  const save = useCallback(
    (username: string, score: Score | undefined) => {
      next.current.set(username, score);
      setUnsaved((before) =>
        new Map(before).set(username, { score, hasFailed: false }),
      );
      void send();
    },
    [send],
  );

  const hasUnsaved = unsaved.size > 0;
  useEffect(() => {
    if (!hasUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsaved]);

  return { unsaved, save };
}
