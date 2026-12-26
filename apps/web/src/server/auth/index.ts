import { enrichSession } from "@tutly/auth/enrich-session";
import { createServerAuth, type ServerAuth } from "@tutly/auth/server";

import {
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GITHUB_CLIENT_ID,
  GITHUB_CLIENT_SECRET,
  ZOOM_CLIENT_ID,
  ZOOM_CLIENT_SECRET,
  BETTER_AUTH_SECRET,
  BETTER_AUTH_URL,
  MCP_ALLOW_DYNAMIC_CLIENT_REGISTRATION,
  MCP_RESOURCE_URL,
} from "@/lib/constants";
import { enqueueAndForget } from "@tutly/api/jobs/enqueue";
import { sendEmail } from "@tutly/api/jobs/send-email";
import { db } from "@tutly/db";
import { createLogger } from "@tutly/logger";
import ResetPasswordEmailTemplate from "@/components/email/ResetPasswordEmailTemplate";

const logger = createLogger("web:auth");

export const auth: ServerAuth = createServerAuth({
  secret: BETTER_AUTH_SECRET,
  baseURL: BETTER_AUTH_URL,
  db,
  useSecureCookies: process.env.NODE_ENV === "production",
  onError: (error) => console.error("password upgrade failed:", error),
  sendResetPassword: async ({ user, url }) => {
    const person = await db.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        name: true,
        username: true,
        organization: { select: { name: true } },
      },
    });
    const { render } = await import("@react-email/render");
    const html = await render(
      ResetPasswordEmailTemplate({
        resetLink: url,
        name: person.name,
        username: person.username,
        college: person.organization?.name,
      }),
    );
    await enqueueAndForget(
      sendEmail,
      { to: user.email, subject: "A new password for Tutly", html },
      { key: url },
    );
  },
  afterEmailVerification: async (user) => {
    await db.user.update({
      where: { id: user.id },
      data: { emailVerified: new Date() },
    });
  },
  // Shared with the API-key path in `resolveSession`.
  customSessionHandler: ({ user, session }) =>
    enrichSession({
      db,
      user,
      session,
      requireStoredSession: true,
      onError: (error) =>
        logger.error({ err: error }, "session enrichment failed"),
    }),
  google:
    GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET }
      : undefined,
  github:
    GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET
      ? { clientId: GITHUB_CLIENT_ID, clientSecret: GITHUB_CLIENT_SECRET }
      : undefined,
  zoom:
    ZOOM_CLIENT_ID && ZOOM_CLIENT_SECRET
      ? { clientId: ZOOM_CLIENT_ID, clientSecret: ZOOM_CLIENT_SECRET }
      : undefined,
  mcp: {
    resource: MCP_RESOURCE_URL,
    loginPage: "/sign-in",
    allowDynamicClientRegistration: MCP_ALLOW_DYNAMIC_CLIENT_REGISTRATION,
  },
  trustedOrigins: () => [
    "https://learn.tutly.in",
    // Set by the platform on its own preview deployments, never by a request.
    ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
      .filter(Boolean)
      .map((host) => `https://${host}`),
    ...(process.env.NODE_ENV === "development"
      ? ["exp://", "exp://**", "http://localhost:*"]
      : []),
  ],
});
