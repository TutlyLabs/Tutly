import type { SessionUser } from "@tutly/auth/session";
import type { EngagementFeature } from "@tutly/utils/engagement";

import { can, toPermissionContext } from "@/lib/permissions/core";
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

/** The League of my courses, and whether I could switch it on for one. */
export function useLeague(user: SessionUser) {
  const { isPending, has } = useFeatures();
  const isAsked = can(toPermissionContext(user), {
    all: [{ featureFlag: ["update"] }],
  });
  const released = api.features.canSwitch.useQuery(undefined, {
    enabled: isAsked,
    staleTime: 10 * 60_000,
  });
  const isOn = has("engagement.league");
  return {
    isPending: isPending || (isAsked && released.isPending),
    hasPage: isOn || (isAsked && released.data === true),
  };
}
