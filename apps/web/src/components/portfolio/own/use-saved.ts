"use client";

import { api } from "@/trpc/react";
import { toast } from "@tutly/ui/toast";

/** After a change: the page is read again, and the change is confirmed. */
export function useSaved() {
  const utils = api.useUtils();
  return async (words?: string) => {
    await Promise.all([
      utils.users.getPublicProfile.invalidate(),
      utils.portfolio.invalidate(),
      utils.profile.invalidate(),
    ]);
    if (words) toast.done(words);
    else toast.saved();
  };
}
