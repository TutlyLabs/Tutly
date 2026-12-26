import type { User as AuthUser, Session } from "better-auth";

import type { Db } from "@tutly/db";

import type { CustomSessionResult, SessionUser } from "./session";

export interface EnrichSessionOptions {
  db: Db;
  user: AuthUser;
  session: Session;
  /** Off for API keys, so background polling does not fake presence. */
  touchLastSeen?: boolean;
  /**
   * On for cookie and bearer sessions, whose cookie copy can outlive the row.
   * API keys and OAuth tokens have no row.
   */
  requireStoredSession?: boolean;
  onError?: (error: unknown) => void;
}

const LAST_SEEN_THRESHOLD_MS = 60 * 1000;

const SIGNED_OUT = { session: null, user: null } as const;

export function isLockedOut(
  user: {
    disabledAt: Date | null;
    banned?: boolean | null;
    banExpires?: Date | null;
  },
  now: Date,
) {
  if (user.disabledAt) return true;
  return Boolean(user.banned) && !(user.banExpires && user.banExpires <= now);
}

/**
 * Enriches a better-auth user into the `SessionUser` that authorization reads.
 *
 * Shared by both session paths. Cookie/bearer sessions get this via
 * `customSession`; API keys bypass that plugin, and a session without `role` or
 * `adminForCourses` makes `isCourseAdmin` throw rather than deny.
 */
export async function enrichSession({
  db,
  user,
  session,
  touchLastSeen = true,
  requireStoredSession = false,
  onError,
}: EnrichSessionOptions): Promise<CustomSessionResult> {
  const now = new Date();
  // A lookup error propagates: the caller turns it into a 5xx so clients keep
  // their session and retry. Only the deliberate cases below sign a user out —
  // a brief database blip must never look like "signed out".
  const prismaUser = await db.user.findUnique({
    where: { id: user.id },
    omit: { oneTimePasswordUntil: false },
    include: {
      organization: true,
      adminForCourses: true,
      sessions: { where: { id: session.id }, select: { id: true } },
    },
  });
  if (!prismaUser) return SIGNED_OUT;

  // Locked accounts lose every session, not just this request.
  if (isLockedOut(prismaUser, now)) {
    await db.session
      .deleteMany({ where: { userId: user.id } })
      .catch((error: unknown) => onError?.(error));
    return SIGNED_OUT;
  }

  if (requireStoredSession && prismaUser.sessions.length === 0) {
    return SIGNED_OUT;
  }

  if (
    touchLastSeen &&
    (!prismaUser.lastSeen ||
      now.getTime() - prismaUser.lastSeen.getTime() > LAST_SEEN_THRESHOLD_MS)
  ) {
    void db.user
      .update({ where: { id: user.id }, data: { lastSeen: now } })
      .catch((error: unknown) => onError?.(error));
  }

  // Computed once here, where every session path passes, so one check caps a
  // temporary-password session everywhere.
  const passwordState = !prismaUser.oneTimePasswordUntil
    ? "ok"
    : prismaUser.oneTimePasswordUntil <= now
      ? "expired"
      : "temporary";

  const safeUser: SessionUser & {
    oneTimePassword?: string;
    oneTimePasswordUntil?: Date | null;
    sessions?: unknown;
  } = { ...prismaUser, passwordState };
  delete safeUser.oneTimePassword;
  delete safeUser.oneTimePasswordUntil;
  delete safeUser.sessions;

  return { user: safeUser, session };
}
