import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { username } from "better-auth/plugins/username";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createRateLimiter, createRedisClient } from "@tutly/redis";

import { CLIENT_IP_HEADER, withClientIp } from "./client-ip";
import {
  ACCOUNT_LIMITS,
  accountRateLimit,
  addressRateLimit,
} from "./rate-limit";

const CAMPUS = "203.0.113.7";

beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => void vi.useRealTimers());

function createHarness() {
  const limiter = createRateLimiter(
    createRedisClient({
      url: undefined,
      logger: { info: vi.fn(), warn: vi.fn() },
    }),
  );
  const auth = betterAuth({
    secret: "a-test-secret-that-is-long-enough-for-this",
    baseURL: "https://app.example.com",
    database: memoryAdapter({
      user: [],
      session: [],
      account: [],
      verification: [],
    }),
    logger: { disabled: true },
    emailAndPassword: {
      enabled: true,
      password: {
        hash: (password) => Promise.resolve(password),
        verify: ({ password, hash }) => Promise.resolve(password === hash),
      },
      sendResetPassword: () => Promise.resolve(),
    },
    advanced: { ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } },
    rateLimit: addressRateLimit(() => limiter),
    plugins: [accountRateLimit(() => limiter), username()],
  });

  const post = (
    path: string,
    body: Record<string, string>,
    headers: Record<string, string> = { "x-forwarded-for": CAMPUS },
  ) =>
    auth.handler(
      withClientIp(
        new Request(`https://app.example.com/api/auth${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://app.example.com",
            ...headers,
          },
          body: JSON.stringify(body),
        }),
      ),
    );

  const signIn = async (email: string, headers?: Record<string, string>) =>
    (await post("/sign-in/email", { email, password: "wrong" }, headers))
      .status;

  return { post, signIn };
}

describe("sign-in limits", () => {
  it("lets a whole campus on one address sign in together", async () => {
    const { signIn } = createHarness();
    const statuses = new Set<number>();
    for (let i = 0; i < 300; i++) {
      statuses.add(await signIn(`student${i}@example.com`));
    }
    expect([...statuses]).toEqual([401]);
  });

  it("stops repeated guesses at one account and leaves classmates alone", async () => {
    const { post, signIn } = createHarness();
    const { limit } = ACCOUNT_LIMITS.signInFromAddress;
    for (let i = 0; i < limit; i++) {
      expect(await signIn("target@example.com")).toBe(401);
    }

    const refused = await post("/sign-in/email", {
      email: " TARGET@example.com",
      password: "wrong",
    });
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("30");
    expect(await refused.json()).toMatchObject({
      message: "Too many requests. Please try again in 30 seconds.",
    });

    expect(await signIn("classmate@example.com")).toBe(401);
  });

  it("limits usernames the same way", async () => {
    const { post } = createHarness();
    const attempt = async (username: string) =>
      (await post("/sign-in/username", { username, password: "wrong" })).status;
    for (let i = 0; i < ACCOUNT_LIMITS.signInFromAddress.limit; i++) {
      expect(await attempt("S100")).toBe(401);
    }
    expect(await attempt("s100")).toBe(429);
  });

  it("caps guesses at one account spread over many addresses", async () => {
    const { signIn } = createHarness();
    const statuses: number[] = [];
    for (let i = 0; i <= ACCOUNT_LIMITS.signIn.limit; i++) {
      statuses.push(
        await signIn("target@example.com", {
          "x-forwarded-for": `198.51.100.${i}`,
        }),
      );
    }
    expect(statuses.filter((s) => s === 429)).toHaveLength(1);
    expect(statuses[statuses.length - 1]).toBe(429);
  });

  it("does not let a caller choose the address it is counted under", async () => {
    const { signIn } = createHarness();
    const statuses: number[] = [];
    for (let i = 0; i <= ACCOUNT_LIMITS.signInFromAddress.limit; i++) {
      statuses.push(
        await signIn("target@example.com", {
          "x-forwarded-for": `1.1.1.${i}, ${CAMPUS}`,
          "cf-connecting-ip": `2.2.2.${i}`,
          [CLIENT_IP_HEADER]: `3.3.3.${i}`,
        }),
      );
    }
    expect(statuses[statuses.length - 1]).toBe(429);
  });

  it("still limits the account when the address is unknown", async () => {
    const { signIn } = createHarness();
    const statuses: number[] = [];
    for (let i = 0; i <= ACCOUNT_LIMITS.signInFromAddress.limit; i++) {
      statuses.push(await signIn("target@example.com", {}));
    }
    expect(statuses[statuses.length - 1]).toBe(429);
    expect(await signIn("classmate@example.com", {})).toBe(401);
  });
});

describe("password reset limits", () => {
  it("allows a few emails per account", async () => {
    const { post } = createHarness();
    const request = async (email: string) =>
      (await post("/request-password-reset", { email })).status;

    for (let i = 0; i < ACCOUNT_LIMITS.passwordReset.limit; i++) {
      expect(await request("target@example.com")).toBe(200);
    }
    expect(await request("target@example.com")).toBe(429);
    expect(await request("classmate@example.com")).toBe(200);
  });
});
