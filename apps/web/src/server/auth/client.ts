import { createAuthClient } from "better-auth/react";
import { apiKeyClient } from "@better-auth/api-key/client";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import {
  customSessionClient,
  inferAdditionalFields,
  usernameClient,
  adminClient,
} from "better-auth/client/plugins";
import { ac, ROLES } from "@tutly/auth/client";

import type { auth } from "@/server/auth";
import { getPreviewUrl } from "@/lib/constants";

const BEARER_TOKEN_KEY = "bearer_token";

export const authClient = createAuthClient({
  baseURL: getPreviewUrl(),
  fetchOptions: {
    onSuccess: async (ctx: {
      data: unknown;
      request: { url: string | URL };
      response: Response;
    }): Promise<void> => {
      if (typeof window === "undefined") return;
      const t = ctx.response.headers.get("set-auth-token");
      if (t) {
        window.localStorage.setItem(BEARER_TOKEN_KEY, t);
        return;
      }
      // A dead bearer token overrides a valid session cookie, so drop it.
      const noSession = !(ctx.data as { user?: unknown } | null)?.user;
      if (
        noSession &&
        String(ctx.request.url).includes("/get-session") &&
        window.localStorage.getItem(BEARER_TOKEN_KEY)
      ) {
        window.localStorage.removeItem(BEARER_TOKEN_KEY);
        authClient.$store.notify("$sessionSignal");
      }
    },
    auth: {
      type: "Bearer" as const,
      token: () =>
        typeof window === "undefined"
          ? ""
          : (window.localStorage.getItem(BEARER_TOKEN_KEY) ?? ""),
    },
  },
  plugins: [
    customSessionClient<typeof auth>(),
    inferAdditionalFields<typeof auth>(),
    usernameClient(),
    adminClient({ ac, roles: ROLES }),
    apiKeyClient(),
    oauthProviderClient(),
  ],
});
