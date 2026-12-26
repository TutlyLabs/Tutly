import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";

import type { Db } from "@tutly/db";

/** New usernames are stored in upper case, which is how sign-in reads them. */
export const normalizeUsername = (username: string) =>
  username.trim().toUpperCase();

/** Uses `in`: a case-insensitive `equals` would read `_` and `%` as wildcards. */
export function findUsernamesIgnoringCase(
  db: Pick<Db, "user">,
  usernames: string[],
) {
  return db.user.findMany({
    where: {
      username: { in: usernames.map(normalizeUsername), mode: "insensitive" },
    },
    select: { id: true, username: true },
  });
}

/**
 * The stored spelling of a typed username. Some older accounts hold lower-case
 * letters; they are matched as they are, because the username also names the
 * person elsewhere. When two accounts differ only by case, the upper-case one
 * keeps the name and no other is guessed.
 */
export async function resolveUsername(db: Pick<Db, "user">, typed: string) {
  const username = normalizeUsername(typed);
  const exact = await db.user.findUnique({
    where: { username },
    select: { id: true },
  });
  if (exact) return username;
  const [match, ...others] = await findUsernamesIgnoringCase(db, [username]);
  return match && others.length === 0 ? match.username : username;
}

const LOOKUP_PATHS = new Set(["/sign-in/username", "/is-username-available"]);

/** Takes over case handling from the username plugin, so list it first. */
export function usernameCase(
  db: Db,
): { id: "username-case" } & Pick<BetterAuthPlugin, "init" | "hooks"> {
  const normalizeStored = (user: Record<string, unknown>) =>
    Promise.resolve(
      typeof user.username === "string"
        ? { data: { ...user, username: normalizeUsername(user.username) } }
        : undefined,
    );

  return {
    id: "username-case",
    init: () => ({
      options: {
        databaseHooks: {
          user: {
            create: { before: normalizeStored },
            update: { before: normalizeStored },
          },
        },
      },
    }),
    hooks: {
      before: [
        {
          matcher: ({ path }) => LOOKUP_PATHS.has(path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const body = ctx.body as { username?: unknown } | undefined;
            if (typeof body?.username !== "string") return;
            const username = await resolveUsername(db, body.username);
            return { context: { body: { ...body, username } } };
          }),
        },
      ],
    },
  };
}

const NOBODY = "nobody@tutly.invalid";

/**
 * Lets "Forgot it?" take a roll number, where the route wants an email address.
 * A number without an address gets the same answer as any other.
 */
export function resetByUsername(
  db: Db,
): { id: "reset-by-username" } & Pick<BetterAuthPlugin, "hooks"> {
  return {
    id: "reset-by-username",
    hooks: {
      before: [
        {
          matcher: ({ path }) => path === "/request-password-reset",
          handler: createAuthMiddleware(async (ctx) => {
            const body = ctx.body as { email?: unknown } | undefined;
            const typed = body?.email;
            if (typeof typed !== "string" || typed.includes("@")) return;
            const user = await db.user.findUnique({
              where: { username: await resolveUsername(db, typed) },
              select: { email: true },
            });
            return {
              context: { body: { ...body, email: user?.email ?? NOBODY } },
            };
          }),
        },
      ],
    },
  };
}
