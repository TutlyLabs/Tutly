import { hash as argon2Hash } from "@node-rs/argon2";
import { hashSync } from "bcryptjs";
import { describe, expect, it } from "vitest";

import { enrichSession } from "./enrich-session";
import {
  ARGON2_PARAMS,
  hashPassword,
  needsRehash,
  verifyPassword,
} from "./password";
import { createServerAuth } from "./server";
import { createMemoryDb } from "./testing/memory-db";

const PASSWORD = "correct horse battery";
const BCRYPT = hashSync(PASSWORD, 4);

describe("password hashing", () => {
  it("writes bcrypt hashes for now", async () => {
    const hash = await hashPassword(PASSWORD);
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(await verifyPassword({ password: PASSWORD, hash })).toBe(true);
    expect(await verifyPassword({ password: "wrong", hash })).toBe(false);
  });

  it("verifies both bcrypt and Argon2id hashes", async () => {
    const argon = await argon2Hash(PASSWORD, ARGON2_PARAMS);
    const older = BCRYPT.replace(/^\$2[aby]\$/, "$2a$");
    for (const hash of [BCRYPT, older, argon]) {
      expect(await verifyPassword({ password: PASSWORD, hash })).toBe(true);
      expect(await verifyPassword({ password: "wrong", hash })).toBe(false);
    }
  });

  it.each(["", "plaintext", "$argon2id$broken", "$1$md5$x"])(
    "rejects the unusable hash %j",
    async (hash) => {
      expect(await verifyPassword({ password: hash, hash })).toBe(false);
    },
  );

  it("knows which hashes a later release will replace", async () => {
    expect(needsRehash(BCRYPT)).toBe(true);
    expect(needsRehash(await argon2Hash(PASSWORD, ARGON2_PARAMS))).toBe(false);
    expect(
      needsRehash(
        await argon2Hash(PASSWORD, { ...ARGON2_PARAMS, memoryCost: 8192 }),
      ),
    ).toBe(true);
  });
});

describe("sign-in", () => {
  const BASE_URL = "http://localhost:3000";

  function setup(stored: string | null) {
    const { db, rows } = createMemoryDb({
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
          password: stored,
        },
      ],
    });
    const auth = createServerAuth({
      secret: "test-secret-test-secret-test-secret",
      baseURL: BASE_URL,
      db,
      useSecureCookies: false,
      sendResetPassword: () => Promise.resolve(),
      customSessionHandler: ({ user, session }) =>
        enrichSession({ db, user, session }),
    });
    const signIn = async (path: string, body: object) => {
      const res = await auth.handler(
        new Request(`${BASE_URL}/api/auth/sign-in/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: BASE_URL },
          body: JSON.stringify(body),
        }),
      );
      return res.status;
    };
    return {
      rows,
      signIn,
      stored: () => rows.account![0]!.password as string,
    };
  }

  const byUsername = { username: "ann", password: PASSWORD };
  const byEmail = { email: "ann@example.com", password: PASSWORD };

  it.each([
    ["username", byUsername],
    ["email", byEmail],
  ])("signs a bcrypt account in by %s, leaving the hash as it is", async (
    path,
    body,
  ) => {
    const app = setup(BCRYPT);
    expect(await app.signIn(path, body)).toBe(200);
    expect(app.stored()).toBe(BCRYPT);
  });

  it("leaves the hash alone when the password is wrong", async () => {
    const app = setup(BCRYPT);
    expect(
      await app.signIn("username", { ...byUsername, password: "wrong-one" }),
    ).toBe(401);
    expect(app.stored()).toBe(BCRYPT);
    expect(app.rows.session).toEqual([]);
  });

  it("rejects an account without a password", async () => {
    expect(await setup(null).signIn("username", byUsername)).toBe(401);
  });
});
