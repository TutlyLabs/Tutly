import { requireMcpAuth } from "@better-auth/mcp";
import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";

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
