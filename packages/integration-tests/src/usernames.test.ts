import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectError } from "./harness/expect";
import { createClassroom, createUser, enroll, uid } from "./harness/factories";
import { as, Browser } from "./harness/session";

const PASSWORD = "correct-horse-battery";
const OTHER_PASSWORD = "another-long-password";

let room: Classroom;
let instructor: Api;

beforeAll(async () => {
  room = await createClassroom();
  instructor = await as(room.instructor);
});

const lowerCase = () => `asha_${uid().toLowerCase()}`;

const accountFor = async (username: string, password = PASSWORD) => {
  const browser = new Browser();
  const { ok } = await browser.signIn(username, password);
  return ok ? (await browser.api.users.getUserProfile.query())?.id : null;
};

const newPerson = (username: string) => ({
  name: "Asha",
  username,
  email: `${uid().toLowerCase()}@example.test`,
  password: PASSWORD,
  role: "STUDENT" as const,
});

describe("a lower-case username", () => {
  it.each([
    [
      "created",
      (username: string) => instructor.users.createUser(newPerson(username)),
    ],
    [
      "imported",
      async (username: string) =>
        (await instructor.users.bulkUpsert([newPerson(username)]))[0]!,
    ],
  ])("works at sign-in once %s", async (_label, add) => {
    const username = lowerCase();
    const { id } = await add(` ${username} `);
    expect(await db.user.findUnique({ where: { id } })).toMatchObject({
      username: username.toUpperCase(),
    });
    expect(await accountFor(username)).toBe(id);
    expect(await accountFor(username.toUpperCase())).toBe(id);
  });
});

describe("an older account with a lower-case username", () => {
  const olderAccount = (username = lowerCase(), password = PASSWORD) =>
    createUser(room.organization, { username, password });

  it("can sign in and keeps its spelling", async () => {
    const user = await olderAccount();
    await enroll(user, room.course, room.mentor);

    expect(await accountFor(user.username)).toBe(user.id);
    expect(await accountFor(user.username.toUpperCase())).toBe(user.id);
    expect(await accountFor(user.username, OTHER_PASSWORD)).toBeNull();
    expect(
      await db.enrolledUsers.count({ where: { username: user.username } }),
    ).toBe(1);
  });

  it("is only renamed when its username is changed", async () => {
    const user = await olderAccount();
    const edit = {
      id: user.id,
      name: "Edited",
      email: user.email!,
      role: "STUDENT" as const,
    };
    const stored = async () =>
      (await db.user.findUniqueOrThrow({ where: { id: user.id } })).username;

    await instructor.users.updateUser({ ...edit, username: user.username });
    expect(await stored()).toBe(user.username);
    await instructor.users.bulkUpsert([
      { ...edit, username: user.username.toUpperCase() },
    ]);
    expect(await stored()).toBe(user.username);

    const renamed = lowerCase();
    await instructor.users.updateUser({ ...edit, username: renamed });
    expect(await stored()).toBe(renamed.toUpperCase());
  });

  it("blocks a new account that differs only by case", async () => {
    const user = await olderAccount();
    const twin = newPerson(user.username.toUpperCase());
    await expectError(instructor.users.createUser(twin), "CONFLICT");
    await expectError(instructor.users.bulkUpsert([twin]), "CONFLICT");
  });

  it("never opens the account of an upper-case twin", async () => {
    const user = await olderAccount();
    const twin = await olderAccount(
      user.username.toUpperCase(),
      OTHER_PASSWORD,
    );

    expect(await accountFor(user.username, OTHER_PASSWORD)).toBe(twin.id);
    expect(await accountFor(user.username, PASSWORD)).toBeNull();
  });

  it("is not guessed between two lower-case twins", async () => {
    const user = await olderAccount();
    await olderAccount(user.username.replace("asha", "Asha"));
    expect(await accountFor(user.username)).toBeNull();
  });

  it("is not matched by a pattern", async () => {
    const user = await olderAccount();
    expect(await accountFor(user.username.replace("_", "%"))).toBeNull();
    expect(
      await accountFor(user.username.replace("asha_", "ashaX")),
    ).toBeNull();
  });
});
