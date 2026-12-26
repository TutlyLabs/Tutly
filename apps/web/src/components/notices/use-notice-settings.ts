"use client";

import { api } from "@/trpc/react";

export const SETTINGS_PATH = "/notifications/settings";

/** There is nothing to choose as long as no phone can be reached. */
export function useHasNoticeSettings() {
  const { data } = api.notificationSettings.getMine.useQuery(undefined, {
    staleTime: 10 * 60_000,
  });
  return Boolean(data?.phones && data.kinds.length > 0);
}
