import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

import type { Db } from "@tutly/db";

/** What a person decides about their own account, or lets others do with it. */
export const OWN_SESSION_PATHS = [
  "/update-user",
  "/change-email",
  "/change-password",
  "/delete-user",
  "/link-social",
  "/unlink-account",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/api-key/create",
  "/api-key/update",
  "/api-key/delete",
  "/oauth2/authorize",
  "/oauth2/consent",
  "/oauth2/continue",
  "/oauth2/create-client",
  "/oauth2/update-client",
  "/oauth2/delete-client",
  "/oauth2/update-consent",
  "/oauth2/delete-consent",
];

/** Staff viewing Tutly as somebody else look around, and change nothing here. */
export function ownSessionOnly(
  db: Db,
): { id: "own-session-only" } & Pick<BetterAuthPlugin, "hooks"> {
  return {
    id: "own-session-only",
    hooks: {
      before: [
        {
          matcher: ({ path }) => OWN_SESSION_PATHS.includes(path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const { sessionToken } = ctx.context.authCookies;
            const cookie = await ctx.getSignedCookie(
              sessionToken.name,
              ctx.context.secret,
            );
            const bearer = ctx.headers
              ?.get("authorization")
              ?.replace(/^bearer\s+/i, "");
            // A signed token carries its signature behind a dot.
            const tokens = [cookie, bearer]
              .filter((token) => typeof token === "string")
              .map((token) => token.split(".")[0]!);
            if (tokens.length === 0) return;
            const viewing = await db.session.findFirst({
              where: { token: { in: tokens }, impersonatedBy: { not: null } },
              select: { id: true },
            });
            if (viewing)
              throw new APIError("FORBIDDEN", {
                message: "Only the person themselves can change this",
              });
          }),
        },
      ],
    },
  };
}
