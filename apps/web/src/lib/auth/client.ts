"use client";

import { mustReplacePassword } from "@tutly/auth/session";

import { authClient } from "@/server/auth/client";

export function useClientSession() {
  const session = authClient.useSession();
  return session;
}

/** Empty as long as the server only takes a new password from this person. */
export function useReadyUserId() {
  const user = authClient.useSession().data?.user;
  return user && !mustReplacePassword(user) ? user.id : undefined;
}
