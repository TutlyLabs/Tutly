import { useCallback, useEffect, useRef, useState } from "react";

import type { Entry } from "@/lib/planner/entries";
import { usePlanActions } from "@/components/plan/use-plan-actions";

const LEAVE_MS = 650;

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
      if (entry.doneAt) return;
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
