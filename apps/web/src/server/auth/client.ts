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
import {
  clearBearerToken,
  dropBrowserBearerToken,
  getBearerToken,
  setBearerToken,
} from "@/lib/bearer-token";
import { getPreviewUrl } from "@/lib/constants";

dropBrowserBearerToken();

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
        setBearerToken(t);
        return;
      }
      // A dead bearer token overrides a valid session cookie, so drop it.
      const noSession = !(ctx.data as { user?: unknown } | null)?.user;
      if (
        noSession &&
        String(ctx.request.url).includes("/get-session") &&
        getBearerToken()
      ) {
        clearBearerToken();
        authClient.$store.notify("$sessionSignal");
      }
    },
    auth: {
      type: "Bearer" as const,
      token: getBearerToken,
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
