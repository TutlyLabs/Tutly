import { requireMcpAuth } from "@better-auth/mcp";
import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";

import type { Db } from "@tutly/db";

import type { ServerAuth } from "./server";

/** Verified claims of an MCP access token (a JWT bound to the MCP resource). */
export type McpAccessTokenClaims = Parameters<
  Parameters<typeof requireMcpAuth>[1]
>[1];

/**
 * Endpoints the `mcp` plugin adds. Re-declared because `./server` registers it
 * as a widened `BetterAuthPlugin`, and so callers never import better-auth.
 */
interface McpAuthApi {
  api: { getOAuthServerConfig: (...args: unknown[]) => unknown };
  handler: (request: Request) => Promise<Response>;
}

const asMcpAuth = (auth: ServerAuth) => auth as unknown as McpAuthApi;

/**
 * Runs a handler only for a request with a valid MCP token. Otherwise returns
 * the 401 + `WWW-Authenticate` challenge that starts the OAuth flow.
 */
export function withTutlyMcpAuth(
  auth: ServerAuth,
  resource: string,
  handler: (
    req: Request,
    claims: McpAccessTokenClaims,
  ) => Response | Promise<Response>,
) {
  return requireMcpAuth(auth, handler, { resource });
}

/** RFC 8414 authorization server metadata. */
export const mcpDiscoveryMetadata = (auth: ServerAuth) =>
  oauthProviderAuthServerMetadata(asMcpAuth(auth));

/** RFC 9728 protected resource metadata, served by the `mcp` plugin. */
export const mcpProtectedResourceMetadata =
  (auth: ServerAuth) => (request: Request) =>
    asMcpAuth(auth).handler(request);

/**
 * A token stays valid until it runs out, so a program the person has removed
 * is stopped here.
 */
export async function isProgramAllowed(
  db: Pick<Db, "oauthClient">,
  claims: McpAccessTokenClaims,
) {
  const clientId = claims.client_id ?? claims.azp;
  if (typeof clientId !== "string" || !claims.sub) return false;
  const program = await db.oauthClient.findUnique({
    where: { clientId },
    select: {
      disabled: true,
      skipConsent: true,
      oauthuserconsents: {
        where: { userId: claims.sub },
        select: { id: true },
        take: 1,
      },
    },
  });
  if (!program || program.disabled) return false;
  return Boolean(program.skipConsent) || program.oauthuserconsents.length > 0;
}
