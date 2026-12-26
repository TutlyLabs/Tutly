import { mustReplacePassword, type PasswordState } from "@tutly/auth/session";

/**
 * Every route that carries a user session calls this right after resolving it.
 * A temporary-password session may do nothing but set a new password, so every
 * other route answers 403 until it does. One guard, one coverage test
 * (`temporary-password-gate.test.ts`) that fails when a new route skips it —
 * cheaper than trusting each route to remember.
 */
export function temporaryPasswordBlock(
  session: { user?: { passwordState?: PasswordState } | null } | null,
): Response | null {
  if (session?.user && mustReplacePassword(session.user)) {
    return new Response("Set a new password to continue.", { status: 403 });
  }
  return null;
}
