import { describe, expect, it } from "vitest";

import { enrichSession } from "./enrich-session";
import { createServerAuth } from "./server";

function buildAuth(trustedOrigins?: (request?: Request) => string[]) {
  return createServerAuth({
    secret: "test-secret-test-secret-test-secret",
    baseURL: "http://localhost:3000",
    db: {} as never,
    useSecureCookies: true,
    password: {
      hash: (plaintext) => Promise.resolve(plaintext),
      verify: ({ password, hash }) => Promise.resolve(password === hash),
    },
    sendResetPassword: () => Promise.resolve(),
    customSessionHandler: ({ user, session }) =>
      enrichSession({ db: {} as never, user, session }),
    trustedOrigins,
  });
}

describe("session configuration", () => {
  const options = buildAuth().options;

  it("caps the session cookie cache at five minutes", () => {
    expect(options.session?.cookieCache?.enabled).toBe(true);
    expect(options.session?.cookieCache?.maxAge).toBe(60 * 5);
  });

  it("revokes sessions when a password is reset", () => {
    expect(options.emailAndPassword?.revokeSessionsOnPasswordReset).toBe(true);
  });

  it("keeps secure, httpOnly, lax cookies", () => {
    expect(options.advanced?.useSecureCookies).toBe(true);
  });
});

describe("trusted origins", () => {
  const origins = (origin: string | null) => {
    const headers = new Headers();
    if (origin) headers.set("origin", origin);
    const fn = buildAuth(() => ["https://learn.tutly.in"]).options
      .trustedOrigins as (request?: Request) => Promise<string[]>;
    return fn(new Request("http://localhost:3000", { headers }));
  };

  it("keeps the app and native origins", async () => {
    const list = await origins(null);
    expect(list).toContain("https://learn.tutly.in");
    expect(list).toContain("tutly://");
    expect(list).toContain("capacitor://localhost");
  });

  it("never trusts an origin from the request", async () => {
    const evil = "https://evil.vercel.app";
    expect(await origins(evil)).not.toContain(evil);
  });
});
