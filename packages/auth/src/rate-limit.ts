import type { BetterAuthOptions, BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

import type { RateLimiter, RateLimitRule } from "@tutly/redis";
import { getRateLimiter, rateLimitMessage } from "@tutly/redis";

import { CLIENT_IP_HEADER, resolveClientIp } from "./client-ip";

const MINUTE = 60;

const SIGN_IN_PATHS = ["/sign-in/email", "/sign-in/username"];
const RESET_PATHS = ["/request-password-reset", "/reset-password"];

/**
 * A whole college can share one address, so these only stop floods. The strict
 * limits below follow the account.
 */
const ADDRESS_LIMITS = {
  signIn: { max: 1_200, window: 5 * MINUTE },
  passwordReset: { max: 600, window: 15 * MINUTE },
  other: { max: 6_000, window: MINUTE },
};

export const ACCOUNT_LIMITS = {
  signIn: { name: "sign-in", limit: 50, windowSeconds: 15 * MINUTE },
  signInFromAddress: {
    name: "sign-in:address",
    limit: 10,
    windowSeconds: 5 * MINUTE,
  },
  passwordReset: {
    name: "password-reset",
    limit: 3,
    windowSeconds: 15 * MINUTE,
  },
} as const satisfies Record<string, RateLimitRule>;

/** Options for the built-in limiter, which counts per address and path. */
export function addressRateLimit(
  limiter: () => RateLimiter = getRateLimiter,
): NonNullable<BetterAuthOptions["rateLimit"]> {
  const forPath =
    (rule?: { max: number; window: number }) =>
    (request: Request, current: { max: number; window: number }) =>
      request.headers.has(CLIENT_IP_HEADER) ? (rule ?? current) : false;

  return {
    enabled: true,
    ...ADDRESS_LIMITS.other,
    customRules: {
      ...Object.fromEntries(
        SIGN_IN_PATHS.map((path) => [path, forPath(ADDRESS_LIMITS.signIn)]),
      ),
      ...Object.fromEntries(
        RESET_PATHS.map((path) => [
          path,
          forPath(ADDRESS_LIMITS.passwordReset),
        ]),
      ),
      "/**": forPath(),
    },
    customStorage: {
      async consume(key, { max, window }) {
        const { allowed, retryAfterSeconds } = await limiter().consume(
          { name: "auth-address", limit: max, windowSeconds: window },
          key,
        );
        return { allowed, retryAfter: allowed ? null : retryAfterSeconds };
      },
    },
  };
}

function accountOf(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const { email, username } = body as { email?: unknown; username?: unknown };
  const account = email ?? username;
  return typeof account === "string" ? account.trim().toLowerCase() : null;
}

export function accountRateLimit(
  limiter: () => RateLimiter = getRateLimiter,
): BetterAuthPlugin {
  return {
    id: "account-rate-limit",
    hooks: {
      before: [
        {
          matcher: ({ path }) =>
            [...SIGN_IN_PATHS, ...RESET_PATHS].includes(path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const account = accountOf(ctx.body);
            if (!account) return;

            const isSignIn = SIGN_IN_PATHS.includes(ctx.path);
            const address = ctx.headers ? resolveClientIp(ctx.headers) : null;
            const results = await Promise.all(
              isSignIn
                ? [
                    limiter().consume(ACCOUNT_LIMITS.signIn, account),
                    limiter().consume(
                      ACCOUNT_LIMITS.signInFromAddress,
                      JSON.stringify([account, address]),
                    ),
                  ]
                : [limiter().consume(ACCOUNT_LIMITS.passwordReset, account)],
            );

            const wait = Math.max(...results.map((r) => r.retryAfterSeconds));
            if (wait > 0) {
              throw new APIError(
                "TOO_MANY_REQUESTS",
                { message: rateLimitMessage(wait) },
                { "Retry-After": String(wait) },
              );
            }
          }),
        },
      ],
    },
  };
}
