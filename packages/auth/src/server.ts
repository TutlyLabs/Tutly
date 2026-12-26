import { randomUUID } from "crypto";
import type { BetterAuthPlugin, User } from "better-auth";
import { apiKey } from "@better-auth/api-key";
import { expo } from "@better-auth/expo";
import { mcp } from "@better-auth/mcp";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware } from "better-auth/api";
import { admin } from "better-auth/plugins/admin";
import { bearer } from "better-auth/plugins/bearer";
import { customSession } from "better-auth/plugins/custom-session";
import { jwt } from "better-auth/plugins/jwt";
import { username } from "better-auth/plugins/username";

import type { Db } from "@tutly/db";
import type { Role } from "@tutly/db/browser";

import type { CustomSessionInput, CustomSessionResult } from "./session";
import { hasPermission } from "./access-control";
import {
  ADMIN_PLUGIN_ROLES,
  assertCanImpersonate,
  DISABLED_ADMIN_PATHS,
} from "./admin-policy";
import { CLIENT_IP_HEADER } from "./client-ip";
import { collegeOrigin } from "./college-address";
import { ownSessionOnly } from "./own-session";
import { hashPassword, verifyPassword } from "./password";
import { upgradePasswordHash } from "./password-upgrade";
import { ac } from "./permissions";
import { accountRateLimit, addressRateLimit } from "./rate-limit";
import { hideTokenFromBrowser } from "./session";
import { resetByUsername, usernameCase } from "./usernames";
import { assertWayInIsOpen } from "./ways-in";

export interface CreateServerAuthOptions {
  secret: string;
  baseURL: string;
  db: Db;
  useSecureCookies: boolean;
  sendResetPassword: (params: {
    user: { id: string; email: string };
    url: string;
  }) => Promise<void>;
  customSessionHandler: (
    input: CustomSessionInput,
  ) => Promise<CustomSessionResult>;
  google?: { clientId: string; clientSecret: string };
  github?: { clientId: string; clientSecret: string };
  zoom?: { clientId: string; clientSecret: string };
  /** Tests may swap in something cheaper; everything else uses `./password`. */
  password?: {
    hash: (plaintext: string) => Promise<string>;
    verify: (data: { password: string; hash: string }) => Promise<boolean>;
  };
  onError?: (error: unknown) => void;
  afterEmailVerification?: (user: User) => Promise<void>;
  trustedOrigins?: (request?: Request) => string[];
  /**
   * Makes this instance the OAuth authorization server for a remote MCP
   * endpoint. Omit it where nothing serves one.
   */
  mcp?: {
    /**
     * Canonical MCP endpoint URL (RFC 8707), and the `aud` of every issued
     * token — changing it invalidates existing grants.
     */
    resource: string;
    loginPage?: string;
    consentPage?: string;
    /**
     * Off by default: Claude and ChatGPT both accept pre-registered
     * credentials, and DCR lets anyone who reaches the endpoint mint them.
     */
    allowDynamicClientRegistration?: boolean;
  };
}

export const API_KEY_PREFIX = "tutly_sk_";

/** 90 days, so a leaked key ages out. */
export const API_KEY_DEFAULT_EXPIRY_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Authorization is enforced by role grants in the router, not by scope.
 *
 * `offline_access` matters: without a refresh token ChatGPT loses access when
 * the access token expires.
 */
export const MCP_SCOPES = ["openid", "profile", "email", "offline_access"];

const MCP_CONSENT_PAGE = "/oauth/consent";

const canManageOAuthClients = (user?: Record<string, unknown>) =>
  hasPermission(user?.role as Role | undefined, { apiKey: ["create"] });

/** What another service gave us is used on the server and nowhere else. */
const SERVER_ONLY_PATHS = ["/get-access-token", "/refresh-token"];

const PASSWORD_SIGN_IN_PATHS = new Set(["/sign-in/email", "/sign-in/username"]);

const NATIVE_TRUSTED_ORIGINS = [
  "tutly://",
  "tutly://*",
  "capacitor://localhost",
  "http://localhost",
  "https://localhost",
];

export function createServerAuth(opts: CreateServerAuthOptions) {
  return betterAuth({
    secret: opts.secret,
    baseURL: opts.baseURL,
    database: prismaAdapter(opts.db, { provider: "postgresql" }),
    advanced: {
      useSecureCookies: opts.useSecureCookies,
      database: { generateId: () => randomUUID() },
      ipAddress: {
        ipAddressHeaders: [CLIENT_IP_HEADER],
        disableIpTracking: false,
      },
    },
    rateLimit: addressRateLimit(),
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: true,
        maxAge: 60 * 5,
      },
    },
    user: {
      modelName: "User",
      fields: { emailVerified: "isEmailVerified" },
    },
    emailAndPassword: {
      enabled: true,
      revokeSessionsOnPasswordReset: true,
      disableSignUp: true,
      password: opts.password ?? {
        hash: hashPassword,
        verify: verifyPassword,
      },
      sendResetPassword: opts.sendResetPassword,
      onPasswordReset: async ({ user }) => {
        await opts.db.user.update({
          where: { id: user.id },
          data: { oneTimePasswordUntil: null },
        });
      },
    },
    emailVerification: {
      afterEmailVerification: opts.afterEmailVerification,
    },
    socialProviders: {
      ...(opts.google?.clientId &&
        opts.google.clientSecret && {
          google: {
            clientId: opts.google.clientId,
            clientSecret: opts.google.clientSecret,
            disableSignUp: true,
          },
        }),
      ...(opts.github?.clientId &&
        opts.github.clientSecret && {
          github: {
            clientId: opts.github.clientId,
            clientSecret: opts.github.clientSecret,
            disableSignUp: true,
          },
        }),
      ...(opts.zoom?.clientId &&
        opts.zoom.clientSecret && {
          zoom: {
            clientId: opts.zoom.clientId,
            clientSecret: opts.zoom.clientSecret,
            disableSignUp: true,
          },
        }),
    },
    plugins: [
      accountRateLimit(),
      ownSessionOnly(opts.db),
      expo(),
      usernameCase(opts.db),
      resetByUsername(opts.db),
      username({
        usernameNormalization: false,
        displayUsernameNormalization: false,
        usernameValidator: (u) => Boolean(u && u.trim().length),
        displayUsernameValidator: (displayUsername) => {
          if (displayUsername) {
            throw new Error(
              "displayUsername is not allowed. Please use username only.",
            );
          }
          return true;
        },
      }),
      bearer(),
      apiKey({
        defaultPrefix: API_KEY_PREFIX,
        requireName: true,
        // Records which client a key was minted for, for revocation.
        enableMetadata: true,
        keyExpiration: {
          defaultExpiresIn: API_KEY_DEFAULT_EXPIRY_MS,
          maxExpiresIn: 365,
        },
        rateLimit: {
          enabled: true,
          // The plugin default of 10/day would not survive one agent run.
          timeWindow: 60 * 60 * 1000,
          maxRequests: 3600,
        },
        // Would short-circuit /get-session and bypass customSession below,
        // yielding a user with no role. `resolveSession` handles keys instead.
        enableSessionForAPIKeys: false,
        schema: { apikey: { fields: { referenceId: "userId" } } },
      }),
      admin({
        ac,
        adminRoles: ["ADMIN", "INSTRUCTOR", "SUPER_ADMIN"],
        impersonationSessionDuration: 60 * 60,
        roles: ADMIN_PLUGIN_ROLES,
      }),
      ...(opts.mcp
        ? [
            jwt({ disableSettingJwtHeader: true }),
            // Widened so this function's return type stays nameable; `./mcp`
            // re-declares what callers need.
            mcp({
              resource: opts.mcp.resource,
              loginPage: opts.mcp.loginPage ?? "/sign-in",
              consentPage: opts.mcp.consentPage ?? MCP_CONSENT_PAGE,
              scopes: MCP_SCOPES,
              // Prisma rejects the seed's default `allowedScopes: null`.
              resources: [
                {
                  identifier: opts.mcp.resource,
                  name: "Tutly MCP",
                  allowedScopes: MCP_SCOPES,
                },
              ],
              allowDynamicClientRegistration:
                opts.mcp.allowDynamicClientRegistration ?? false,
              allowUnauthenticatedClientRegistration:
                opts.mcp.allowDynamicClientRegistration ?? false,
              clientPrivileges: ({ user }) => canManageOAuthClients(user),
              resourcePrivileges: ({ user }) => user?.role === "SUPER_ADMIN",
              // The 1.6 `oauthAccessToken` and `oauthConsent` tables are kept.
              schema: {
                oauthAccessToken: { modelName: "oauthOpaqueAccessToken" },
                oauthConsent: { modelName: "oauthUserConsent" },
              },
            }) as BetterAuthPlugin,
          ]
        : []),
      // Must stay last: it overrides /get-session.
      customSession(async (input, ctx): Promise<CustomSessionResult> => {
        const result = await opts.customSessionHandler(input);
        return hideTokenFromBrowser(result, Boolean(ctx.request));
      }),
    ],
    disabledPaths: [
      ...DISABLED_ADMIN_PATHS,
      ...SERVER_ONLY_PATHS,
      ...(opts.mcp ? ["/token"] : []),
    ],
    databaseHooks: {
      session: {
        create: {
          before: async (session, ctx) => {
            await assertWayInIsOpen(opts.db, session.userId, ctx);
            const { impersonatedBy } = session as { impersonatedBy?: string };
            if (!impersonatedBy) return;
            await assertCanImpersonate(opts.db, impersonatedBy, session.userId);
          },
        },
      },
    },
    hooks: {
      // Prisma lists can't be null, so an unscoped client would read back
      // with no scopes rather than inheriting the provider's.
      before: createAuthMiddleware(async (ctx) => {
        const body = ctx.body as { scope?: string } | undefined;
        if (ctx.path.endsWith("/oauth2/create-client") && body && !body.scope) {
          return {
            context: { body: { ...body, scope: MCP_SCOPES.join(" ") } },
          };
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (opts.password || !PASSWORD_SIGN_IN_PATHS.has(ctx.path)) return;
        const userId = ctx.context.newSession?.user.id;
        const { password } = (ctx.body ?? {}) as { password?: unknown };
        if (!userId || typeof password !== "string") return;
        // Sign-in already succeeded; a failed upgrade is retried next time.
        await upgradePasswordHash(opts.db, userId, password).catch(
          (error: unknown) => opts.onError?.(error),
        );
      }),
    },
    trustedOrigins: async (request) => [
      ...(opts.trustedOrigins?.(request) ?? []),
      ...NATIVE_TRUSTED_ORIGINS,
      ...(await collegeOrigin(opts.db, request, {
        baseURL: opts.baseURL,
        isSecure: opts.useSecureCookies,
      })),
    ],
  });
}

export type ServerAuth = ReturnType<typeof createServerAuth>;
