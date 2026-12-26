import { hashSync } from "bcryptjs";
import { describe, expect, it, vi } from "vitest";

import { createMemoryDb } from "./testing/memory-db";

const MAIN = "https://learn.example.com";
const COLLEGE = "https://lakeside.example.com";
const PASSWORD = "correct horse battery";

const { db } = createMemoryDb({
  user: [
    {
      id: "user-1",
      name: "Ann",
      username: "ANN",
      email: "ann@example.com",
      role: "STUDENT",
    },
  ],
  account: [
    {
      id: "account-1",
      accountId: "user-1",
      userId: "user-1",
      providerId: "credential",
      password: hashSync(PASSWORD, 4),
    },
  ],
  organizationDomain: [
    { id: "1", domain: "lakeside.example.com", status: "ACTIVE" },
    { id: "2", domain: "waiting.example.com", status: "PENDING_VERIFICATION" },
  ],
});

// In a test the library leaves out the check that this is about.
vi.stubEnv("NODE_ENV", "production");
vi.stubEnv("TEST", "");
const { createServerAuth } = await import("./server");
const auth = createServerAuth({
  secret: "test-secret-test-secret-test-secret",
  baseURL: MAIN,
  db,
  useSecureCookies: true,
  sendResetPassword: () => Promise.resolve(),
  customSessionHandler: ({ user, session }) =>
    Promise.resolve({ user, session } as never),
});

const post = (
  path: string,
  body: object,
  { origin, host = new URL(origin).host }: { origin: string; host?: string },
) =>
  auth.handler(
    new Request(`${MAIN}/api/auth/${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: "theme=dark",
        origin,
        host,
      },
      body: JSON.stringify(body),
    }),
  );

const byNumber = { username: "ann", password: PASSWORD };
const byEmail = { email: "ann@example.com", password: PASSWORD };

describe.each([MAIN, COLLEGE])("at %s", (origin) => {
  it("lets people in by number and by email, and out again", async () => {
    const answers = [
      await post("sign-in/username", byNumber, { origin }),
      await post("sign-in/email", byEmail, { origin }),
      await post("sign-out", {}, { origin }),
    ];
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200]);
  });
});

it.each([
  ["an address nobody added", { origin: "https://other.example.com" }],
  ["one that is not ready", { origin: "https://waiting.example.com" }],
  ["one without encryption", { origin: "http://lakeside.example.com" }],
  ["another port", { origin: `${COLLEGE}:8443` }],
  ["one that asks another", { origin: COLLEGE, host: "learn.example.com" }],
])("does not know %s", async (_, from) => {
  expect((await post("sign-in/email", byEmail, from)).status).toBe(403);
});
