import { useCallback, useEffect, useRef, useState } from "react";

import type { Entry } from "@/lib/planner/entries";
import { goalOf } from "@/lib/planner/trackers";
import { dayKeyOf } from "@tutly/utils/engagement";
import { usePlanActions } from "@/components/plan/use-plan-actions";

const LEAVE_MS = 650;

/** "1 of 2" stays in the list, the second one finishes the day. */
function isLastStep({ tracked }: Entry): boolean {
  if (!tracked || tracked.tracker.kind !== "LIST") return true;
  const today = tracked.days.get(dayKeyOf(new Date())) ?? 0;
  return today + 1 >= (goalOf(tracked.tracker) ?? 1);
}

/**
 * Ticking saves at once. On the page the row keeps its place for a moment, so
 * that one sees what happened before the list closes the gap.
 */
export function useLeaving() {
  const { toggle: save } = usePlanActions();
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(clearTimeout);
  }, []);

  const toggle = useCallback(
    (entry: Entry) => {
      save(entry);
      if (entry.doneAt || !isLastStep(entry)) return;
      const { id } = entry;
      setLeaving((before) => new Set(before).add(id));
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        setLeaving((before) => {
          const after = new Set(before);
          after.delete(id);
          return after;
        });
      }, LEAVE_MS);
      timers.current.add(timer);
    },
    [save],
  );
  return { leaving, toggle };
}
