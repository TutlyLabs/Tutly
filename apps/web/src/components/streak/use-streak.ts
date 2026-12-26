"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useFeatures } from "@/lib/use-feature";
import { api } from "@/trpc/react";
import { toast } from "@tutly/ui/toast";
import { dayKeyOf } from "@tutly/utils/engagement";

import type { Streak } from "./words";
import { isWeekShown } from "./WeekDays";
import { dayCountsText } from "./words";

/** Calls after which the day may count. The server decides whether it does. */
const COUNTING = new Set([
  "engagement.classOpen",
  "notes.updateNote",
  "submissions.createSubmission",
  "submissions.submitExternalLink",
  "submissions.submitWorkspace",
]);
/** The server works out the day after it has answered. */
const SETTLE_MS = 2_000;
/** For what is counted without a call from this page, such as attendance. */
const REFRESH_MS = 5 * 60_000;

const todayIn = (streak: Streak | undefined) => {
  const today = dayKeyOf(new Date());
  return streak?.week.days.find(({ day }) => day === today);
};

export const isTodayDone = (streak: Streak) => !!todayIn(streak)?.isActive;

/** The streak of the student, or `null` where it is off or not known yet. */
export function useStreak({ isStudent }: { isStudent: boolean }) {
  const isOn = useFeatures({ isAsked: isStudent }).has("engagement.streak");
  const { data } = api.engagement.streak.useQuery(undefined, {
    enabled: isStudent && isOn,
    staleTime: 60_000,
    refetchInterval: ({ state }) =>
      todayIn(state.data)?.isActive ? false : REFRESH_MS,
  });

  const queryClient = useQueryClient();
  const utils = api.useUtils();
  const isWaiting = !!data && !todayIn(data)?.isActive;
  useEffect(() => {
    if (!isWaiting) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = queryClient.getMutationCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") return;
      const [path] = (event.mutation.options.mutationKey ?? []) as string[][];
      if (!path || !COUNTING.has(path.join("."))) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        void utils.engagement.streak.invalidate();
        void utils.home.week.invalidate();
      }, SETTLE_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [isWaiting, queryClient, utils]);

  const before = useRef<{ day: string; isActive: boolean } | null>(null);
  useEffect(() => {
    const today = todayIn(data);
    if (!data || !today) return;
    const { day, isActive } = today;
    const last = before.current;
    before.current = { day, isActive };
    const isNew = last?.day === day && !last.isActive && isActive;
    if (isNew && !isWeekShown()) toast.done(dayCountsText(data));
  }, [data]);

  return data ?? null;
}
