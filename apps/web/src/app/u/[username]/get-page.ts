import "server-only";

import { cache } from "react";

import { api } from "@/trpc/server";

/** `null` for a page that is private or does not exist. */
export const getPage = cache(async (username: string) => {
  const page = await api.users.getPublicProfile({ username }).catch(() => null);
  return page && !("isPrivate" in page) ? page : null;
});
