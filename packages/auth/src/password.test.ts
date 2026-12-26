import { hash as argon2Hash } from "@node-rs/argon2";
import { hashSync } from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@tutly/db";

import { enrichSession } from "./enrich-session";
import {
  ARGON2_PARAMS,
  hashPassword,
  needsRehash,
  verifyPassword,
} from "./password";
import { upgradePasswordHash } from "./password-upgrade";
import { createServerAuth } from "./server";
import { createMemoryDb } from "./testing/memory-db";

const PASSWORD = "correct horse battery";
const BCRYPT = hashSync(PASSWORD, 4);

describe("password hashing", () => {
  it("creates Argon2id hashes with the chosen parameters", async () => {
    const hash = await hashPassword(PASSWORD);
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await hashPassword(PASSWORD)).not.toBe(hash);
    expect(await verifyPassword({ password: PASSWORD, hash })).toBe(true);
    expect(await verifyPassword({ password: "wrong", hash })).toBe(false);
  });

  it("still verifies bcrypt hashes", async () => {
    const older = BCRYPT.replace(/^\$2[aby]\$/, "$2a$");
    for (const hash of [BCRYPT, older]) {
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

  it("knows which hashes to replace", async () => {
    expect(needsRehash(BCRYPT)).toBe(true);
    expect(needsRehash(await hashPassword(PASSWORD))).toBe(false);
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
    const onError = vi.fn();
    const auth = createServerAuth({
      secret: "test-secret-test-secret-test-secret",
      baseURL: BASE_URL,
      db,
      useSecureCookies: false,
      sendResetPassword: () => Promise.resolve(),
      customSessionHandler: ({ user, session }) =>
        enrichSession({ db, user, session }),
      onError,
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
      db,
      onError,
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
  ])("replaces a bcrypt hash after signing in by %s", async (path, body) => {
    const app = setup(BCRYPT);
    expect(await app.signIn(path, body)).toBe(200);
    const upgraded = app.stored();
    expect(needsRehash(upgraded)).toBe(false);

    expect(await app.signIn(path, body)).toBe(200);
    expect(app.stored()).toBe(upgraded);
  });

  it("leaves the hash alone when the password is wrong", async () => {
    const app = setup(BCRYPT);
    expect(
      await app.signIn("username", { ...byUsername, password: "wrong-one" }),
    ).toBe(401);
    expect(app.stored()).toBe(BCRYPT);
    expect(app.rows.session).toEqual([]);
  });

  it("signs in even when the upgrade cannot be saved", async () => {
    const app = setup(BCRYPT);
    app.db.account.updateMany = vi
      .fn()
      .mockRejectedValue(new Error("offline")) as never;
    expect(await app.signIn("username", byUsername)).toBe(200);
    expect(app.onError).toHaveBeenCalledOnce();
    expect(app.stored()).toBe(BCRYPT);
  });

  it("rejects an account without a password", async () => {
    expect(await setup(null).signIn("username", byUsername)).toBe(401);
  });
});

describe("upgradePasswordHash", () => {
  let updateMany: ReturnType<typeof vi.fn>;
  const db = (password: string | null) =>
    ({
      account: {
        findFirst: vi.fn().mockResolvedValue({ id: "account-1", password }),
        updateMany,
      },
    }) as unknown as Db;

  beforeEach(() => {
    updateMany = vi.fn().mockResolvedValue({ count: 0 });
  });

  it("yields to a password that changed meanwhile", async () => {
    expect(await upgradePasswordHash(db(BCRYPT), "user-1", PASSWORD)).toBe(
      false,
    );
    expect(updateMany.mock.calls[0]?.[0]).toMatchObject({
      where: { id: "account-1", password: BCRYPT },
    });
  });

  it("never stores an unproven password", async () => {
    expect(await upgradePasswordHash(db(BCRYPT), "user-1", "other")).toBe(
      false,
    );
    expect(updateMany).not.toHaveBeenCalled();
  });
});
