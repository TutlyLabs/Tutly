import type { User as AuthUser, Session } from "better-auth";

import type { Course, Organization, Role, User } from "@tutly/db/browser";

/**
 * "temporary" and "expired" both cap a session to replacing its own password;
 * "ok" is an account with its own password.
 */
export type PasswordState = "ok" | "temporary" | "expired";

/**
 * Shape produced by the `customSession` handler: the Prisma user enriched with
 * the relations every authorization decision needs, minus the secret columns.
 */
export type SessionUser = Omit<
  User,
  "oneTimePassword" | "oneTimePasswordUntil"
> & {
  role: Role;
  organization: Organization | null;
  adminForCourses: Omit<Course, "markColumns">[];
  /** Absent is treated as "ok"; `enrichSession` sets it on every real session. */
  passwordState?: PasswordState;
};

/**
 * True while the credential is a temporary password: the one place every entry
 * point (tRPC, route handlers, API keys, OAuth) reads to cap the session to
 * setting a new password and signing out.
 */
export function mustReplacePassword(user: { passwordState?: PasswordState }) {
  return user.passwordState === "temporary" || user.passwordState === "expired";
}

export type SessionWithUser = {
  user: SessionUser;
  session: Session;
};

/** A session that better-auth has resolved but may be anonymous. */
export type MaybeSession = SessionWithUser | null;

/** What better-auth hands the `customSession` handler before enrichment. */
export type CustomSessionInput = {
  user: AuthUser;
  session: Session;
};

/**
 * The enriched session, or the anonymous shape when the account is disabled.
 * Deliberately narrow: better-auth infers the client-side session type from it,
 * so widening it here degrades `useSession()` everywhere.
 */
export type CustomSessionResult =
  | SessionWithUser
  | { user: null; session: null };

/**
 * The session token is a credential; a browser authenticates with the cookie
 * and never needs it in the JSON body, where script or a persisted cache could
 * read it. In-process callers (`isHttp` false) still get it.
 */
export function hideTokenFromBrowser(
  result: CustomSessionResult,
  isHttp: boolean,
): CustomSessionResult {
  if (!isHttp || !result.session) return result;
  return { ...result, session: { ...result.session, token: "" } };
}
