import { useMemo } from "react";

import type { DayKey } from "@tutly/utils/engagement";

import { entriesOf } from "./entries";
import { useCourseWork, usePlan } from "./PlannerProvider";
import { trackedOf } from "./trackers";

/** Everything that stands on the lists: own todos, course work and trackers. */
export function useEntries(today: DayKey) {
  const { todos, trackers, entries: records } = usePlan();
  const { work } = useCourseWork();
  const tracked = useMemo(
    () => trackedOf(trackers, records),
    [trackers, records],
  );
  const entries = useMemo(
    () => entriesOf(todos, work?.items ?? [], tracked, today),
    [todos, work, tracked, today],
  );
  return { entries, tracked };
}
