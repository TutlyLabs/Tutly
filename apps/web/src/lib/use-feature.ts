import type { EngagementFeature } from "@tutly/utils/engagement";

import { api } from "@/trpc/react";

/** Whether a feature is on in this course, or without one in any of mine. */
export function useFeature(
  feature: EngagementFeature,
  { courseId, isAsked = true }: { courseId?: string; isAsked?: boolean } = {},
): boolean {
  const { data } = api.features.mine.useQuery(undefined, {
    enabled: isAsked,
    staleTime: 10 * 60_000,
  });
  return (
    data?.some(
      (course) =>
        (!courseId || course.courseId === courseId) &&
        course.features.includes(feature),
    ) ?? false
  );
}
