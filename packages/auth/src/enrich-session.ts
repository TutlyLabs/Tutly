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

function isLockedOut(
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
  // Fail closed: a lookup error signs the request out rather than passing a
  // half-built user that carries a role but none of the tenancy relations.
  let prismaUser;
  try {
    prismaUser = await db.user.findUnique({
      where: { id: user.id },
      include: {
        organization: true,
        adminForCourses: true,
        sessions: { where: { id: session.id }, select: { id: true } },
      },
    });
  } catch (error) {
    onError?.(error);
    return SIGNED_OUT;
  }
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

  const safeUser: SessionUser & {
    oneTimePassword?: string;
    sessions?: unknown;
  } = { ...prismaUser };
  delete safeUser.oneTimePassword;
  delete safeUser.sessions;

  return { user: safeUser, session };
}
