import { authClient } from "@/server/auth/client";
import { api } from "@/trpc/react";

/** The menu reads the college from the session, so both are asked again. */
export function useSettingsSaved() {
  const utils = api.useUtils();
  return async () => {
    authClient.$store.notify("$sessionSignal");
    await utils.college.invalidate();
  };
}
