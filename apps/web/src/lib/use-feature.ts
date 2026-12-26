import type { EngagementFeature } from "@tutly/utils/engagement";

import { api } from "@/trpc/react";

/** What is switched on in my courses. `courseIn` names the first one with it. */
export function useFeatures({ isAsked = true }: { isAsked?: boolean } = {}) {
  const { data, isPending } = api.features.mine.useQuery(undefined, {
    enabled: isAsked,
    staleTime: 10 * 60_000,
  });
  const courseIn = (feature: EngagementFeature) =>
    data?.find((course) => course.features.includes(feature))?.courseId ?? null;
  return {
    isPending: isAsked && isPending,
    courseIn,
    has: (feature: EngagementFeature) => courseIn(feature) !== null,
    hasIn: (courseId: string, feature: EngagementFeature) =>
      data?.some(
        (course) =>
          course.courseId === courseId && course.features.includes(feature),
      ) ?? false,
  };
}
