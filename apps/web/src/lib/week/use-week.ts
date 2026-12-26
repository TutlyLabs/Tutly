import { useMemo } from "react";

import type { DayKey } from "@tutly/utils/engagement";
import { addDays, dayKeyOf } from "@tutly/utils/engagement";

import { sumSince } from "../focus/timer";
import { useCourseWork, usePlan } from "../planner/PlannerProvider";
import { useEntries } from "../planner/use-entries";
import { useNow } from "../planner/use-now";
import { cardWeek, thingsOf } from "./things";

/** Everything that was finished in the week of the card. */
export function useWeek() {
  const now = useNow();
  const week: DayKey = cardWeek(now);
  const { todos, sessions, isReady, isOffline } = usePlan();
  const { work, isFailed } = useCourseWork();
  const { tracked } = useEntries(dayKeyOf(now));
  const { things, days } = useMemo(
    () => thingsOf({ todos, work: work?.items ?? [], tracked }, week),
    [todos, work, tracked, week],
  );
  const { minutes } = sumSince(sessions, week, now, addDays(week, 6));
  return {
    week,
    things,
    days,
    tracked,
    minutes,
    isWaiting: !isOffline && (!isReady || (!work && !isFailed)),
  };
}
