import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import * as authRoute from "@/app/api/auth/[...all]/route";
import * as trpcRoute from "@/app/api/trpc/[trpc]/route";
import { createTRPCClient, httpLink } from "@trpc/client";
import superjson from "superjson";

import type { AppRouter } from "@tutly/api";
import { createCaller, createTRPCContext } from "@tutly/api";
import { enrichSession } from "@tutly/auth/enrich-session";
import { db } from "@tutly/db";

const ORIGIN = "http://localhost:3000";
const headers = new Headers({ "x-trpc-source": "integration-tests" });

/**
 * Calls procedures as a user, with the session the web app would build. The
 * limit of calls a minute is off for a test that calls everything.
 */
export async function as(
  user: { id: string },
  { isUnlimited = false }: { isUnlimited?: boolean } = {},
) {
  const now = new Date();
  const { user: sessionUser, session } = await enrichSession({
    db,
    user: { id: user.id } as Parameters<typeof enrichSession>[0]["user"],
    session: {
      id: randomUUID(),
      token: randomUUID(),
      userId: user.id,
      createdAt: now,
      updatedAt: now,
      expiresAt: new Date(now.getTime() + 60_000),
    },
    touchLastSeen: false,
  });
  const context = await createTRPCContext({
    headers,
    session: sessionUser && session ? { user: sessionUser, session } : null,
  });
  return createCaller(isUnlimited ? { ...context, internal: true } : context);
}

export async function anonymous() {
  return createCaller(await createTRPCContext({ headers, session: null }));
}

export type Api = Awaited<ReturnType<typeof as>>;

interface HttpRoute {
  GET: (request: NextRequest) => Response | Promise<Response>;
  POST: (request: NextRequest) => Response | Promise<Response>;
}

/** A program that signs its calls with a key or token instead of cookies. */
export const clientWithToken = (token: string) =>
  createTRPCClient<AppRouter>({
    links: [
      httpLink({
        url: `${ORIGIN}/api/trpc`,
        transformer: superjson,
        headers: { authorization: `Bearer ${token}` },
        fetch: async (url, init) =>
          trpcRoute[init?.method === "POST" ? "POST" : "GET"](
            new NextRequest(String(url), {
              method: init?.method,
              headers: init?.headers as Record<string, string>,
              body: init?.body as string | undefined,
            }),
          ),
      }),
    ],
  });

/** A browser: keeps cookies and talks to the web app's own route handlers. */
export class Browser {
  private cookies = new Map<string, string>();
  private readonly ip = Array.from({ length: 4 }, () =>
    Math.floor(Math.random() * 254 + 1),
  ).join(".");

  readonly api = createTRPCClient<AppRouter>({
    links: [
      httpLink({
        url: `${ORIGIN}/api/trpc`,
        transformer: superjson,
        fetch: (url, init) =>
          this.send(trpcRoute, String(url), {
            method: init?.method,
            body: init?.body as string | undefined,
          }),
      }),
    ],
  });

  auth(path: string, body?: object) {
    return this.send(authRoute, `${ORIGIN}/api/auth${path}`, {
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
    });
  }

  signIn(identifier: string, password: string) {
    return identifier.includes("@")
      ? this.auth("/sign-in/email", { email: identifier, password })
      : this.auth("/sign-in/username", { username: identifier, password });
  }

  /** Calls one of the web app's other route handlers. */
  call(route: Partial<HttpRoute>, path: string, body?: object) {
    return this.send(route, `${ORIGIN}${path}`, {
      method: body ? "POST" : "GET",
      body: body instanceof FormData ? body : body && JSON.stringify(body),
    });
  }

  private async send(
    route: Partial<HttpRoute>,
    url: string,
    init: { method?: string; body?: string | FormData },
  ) {
    const method = init.method === "POST" ? "POST" : "GET";
    const response = await route[method]!(
      new NextRequest(url, {
        method,
        body: init.body,
        headers: {
          ...(init.body instanceof FormData
            ? {}
            : { "content-type": "application/json" }),
          "x-real-ip": this.ip,
          origin: ORIGIN,
          cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        },
      }),
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [pair = "", ...attributes] = cookie.split("; ");
      const name = pair.slice(0, pair.indexOf("="));
      const value = pair.slice(name.length + 1);
      if (!value || attributes.includes("Max-Age=0")) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return response;
  }
}
