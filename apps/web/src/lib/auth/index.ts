"use server";

import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { headers } from "next/headers";
import { cache } from "react";
import type { SessionUser, SessionWithUser } from "@tutly/auth/session";

export type { SessionUser, SessionWithUser };

export const getServerSession = cache(
  async (): Promise<SessionWithUser | null> => {
    // An anonymous request resolves to null; a lookup error is left to throw so
    // a brief database blip renders an error (and retries) rather than bouncing
    // a signed-in person to the sign-in page.
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    if (!session?.user) {
      return null;
    }
    return session as SessionWithUser;
  },
);

export async function getServerSessionOrRedirect(): Promise<SessionWithUser> {
  const session = await getServerSession();

  if (!session?.user) {
    redirect("/sign-in");
  }

  return session;
}
