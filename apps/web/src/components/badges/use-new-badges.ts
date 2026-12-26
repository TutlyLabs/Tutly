"use client";

import { useEffect, useRef } from "react";

import { useAfterCounting } from "@/components/streak/use-after-counting";
import { useFeatures } from "@/lib/use-feature";
import { api } from "@/trpc/react";
import { toast } from "@tutly/ui/toast";
import { BADGES } from "@tutly/utils/engagement";

/**
 * Says it when something the student just did earned a badge. What came while
 * they were away waits on the page of badges.
 */
export function useNewBadges({ isStudent }: { isStudent: boolean }) {
  const isOn = useFeatures({ isAsked: isStudent }).has("engagement.badges");
  const utils = api.useUtils();
  const isAsking = useRef(false);
  const known = useRef<Map<string, number> | null>(null);
  const { data } = api.engagement.badges.useQuery(undefined, {
    enabled: isStudent && isOn,
    staleTime: 5 * 60_000,
  });
  useAfterCounting(isStudent && isOn, () => {
    isAsking.current = true;
    void utils.engagement.badges.invalidate();
  });
  useEffect(() => {
    if (!data) return;
    const before = known.current;
    known.current = new Map(data.earned.map(({ id, count }) => [id, count]));
    const [news] = data.earned.filter(
      ({ id, count, isSeen }) => !isSeen && count > (before?.get(id) ?? 0),
    );
    if (before && news && isAsking.current) {
      isAsking.current = false;
      toast.done(`New badge: ${BADGES[news.id].name}`);
    }
  }, [data]);
}
