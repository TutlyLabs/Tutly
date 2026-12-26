import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";

import type { AuthMethod } from "@tutly/auth/api-key-session";
import type {
  ActionsOf,
  PermissionRequest,
  Resource,
} from "@tutly/auth/permissions";
import type { SessionUser, SessionWithUser } from "@tutly/auth/session";
import { mustReplacePassword } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { withRequestLogging, withTiming } from "./lib/request-logging";
import { hasPermission } from "@tutly/auth/access-control";
import { db } from "@tutly/db";
import { createLogger } from "@tutly/logger";
import { withProcedureTelemetry } from "@tutly/telemetry/procedure";

import { enforceRateLimit, withRetryAfter } from "./lib/rate-limit";

const logger = createLogger("api:trpc");

export interface SessionContext {
  user: SessionUser | null;
  session: SessionWithUser["session"] | null;
}

export interface TRPCContext {
  db: Db;
  session: SessionContext | null;
  token: string | null;
  source: string;
  headers: Headers;
  /** How the caller authenticated, for auditing agent traffic. */
  authMethod: AuthMethod;
  /** Set by background jobs only; nothing in a request can set it. */
  internal?: true;
}

/** Session narrowed to an authenticated user, as seen inside protected procedures. */
export interface AuthedSessionContext extends SessionContext {
  user: SessionUser;
}

export const createTRPCContext = async (opts: {
  headers: Headers;
  session: SessionContext | null;
  authMethod?: AuthMethod;
}): Promise<TRPCContext> => {
  const source = opts.headers.get("x-trpc-source") ?? "unknown";
  const token = opts.headers.get("authorization") ?? null;
  const authMethod = opts.authMethod ?? "session";

  logger.debug(
    { source, authMethod, userId: opts.session?.user?.id ?? null },
    "trpc request received",
  );

  return {
    session: opts.session,
    db,
    token,
    source,
    headers: opts.headers,
    authMethod,
  };
};

const t = initTRPC.context<TRPCContext>().create({
  transformer: superjson,
  errorFormatter: withRetryAfter,
});

export const createCallerFactory = t.createCallerFactory;
export const createTRPCRouter = t.router;

const timingMiddleware = t.middleware((opts) =>
  withTiming(opts, () => opts.next()),
);

const errorLoggingMiddleware = t.middleware((opts) =>
  withRequestLogging(opts, () => opts.next()),
);

const rateLimitMiddleware = t.middleware(async ({ ctx, next, path }) => {
  await enforceRateLimit(ctx, path);
  return next();
});

const baseProcedure = t.procedure
  .use(errorLoggingMiddleware)
  .use(timingMiddleware)
  .use(rateLimitMiddleware);

export const publicProcedure = baseProcedure.use((opts) =>
  withProcedureTelemetry(opts, () => opts.next()),
);

/** The only call a temporary-password session may make; everything else waits. */
const PASSWORD_CHANGE_PATHS = new Set(["users.setInitialPassword"]);

export const protectedProcedure = publicProcedure.use(({ ctx, next, path }) => {
  if (!ctx.session?.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  // A temporary or expired password caps the session to setting a new one, in
  // one place for every procedure. The client reads the code to send the person
  // to the "set a password" screen.
  if (
    mustReplacePassword(ctx.session.user) &&
    !PASSWORD_CHANGE_PATHS.has(path)
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "PASSWORD_CHANGE_REQUIRED",
    });
  }
  return next({
    ctx: {
      ...ctx,
      session: { ...ctx.session, user: ctx.session.user },
    },
  });
});

const STAFF_ROLES = new Set(["INSTRUCTOR", "ADMIN", "SUPER_ADMIN"]);

/** Course-staff gate: INSTRUCTOR, ADMIN or SUPER_ADMIN. */
export const staffProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!STAFF_ROLES.has(ctx.session.user.role)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Staff access required",
    });
  }
  return next();
});

/** Everyone above STUDENT — staff plus mentors. */
export const mentorProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.session.user.role === "STUDENT") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Mentor access required",
    });
  }
  return next();
});

export const superAdminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.session.user.role !== "SUPER_ADMIN") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Super admin access required",
    });
  }
  return next();
});

/**
 * Gates a procedure on a single static role grant from `@tutly/auth`. The
 * resource/action pair is checked at compile time, so an action that does not
 * exist on that resource fails typecheck rather than silently passing.
 *
 * Static grants are role-wide: anything scoped to a course, enrolment or record
 * still needs a runtime check from `./lib/authorization`.
 */
export function permissionProcedure<R extends Resource>(
  resource: R,
  action: ActionsOf<R>,
) {
  const request = { [resource]: [action] } as PermissionRequest;
  return protectedProcedure.use(({ ctx, next }) => {
    if (!hasPermission(ctx.session.user.role, request)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You do not have permission to perform this action",
      });
    }
    return next();
  });
}
