import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import { createClassroom, setPassword } from "./harness/factories";
import { as, Browser, clientWithToken } from "./harness/session";

const PASSWORD = "correct-horse-battery";

let room: Classroom;
let browser: Browser;

const signedIn = async (user: TestUser) => {
  const visitor = new Browser();
  await visitor.signIn(user.username, PASSWORD);
  return visitor;
};

const createKey = async () => {
  const response = await browser.auth("/api-key/create", { name: "Laptop" });
  expect(response.status).toBe(200);
  return (await response.json()) as { id: string; key: string };
};

const owner = (key: string) =>
  clientWithToken(key)
    .users.getUserProfile.query()
    .then(
      (profile) => profile?.id,
      () => null,
    );

beforeEach(async () => {
  room = await createClassroom();
  await setPassword(room.instructor, PASSWORD);
  await setPassword(room.student, PASSWORD);
  browser = await signedIn(room.instructor);
});

describe("API keys", () => {
  it("act as their owner without storing the key itself", async () => {
    const { id, key } = await createKey();
    expect(await owner(key)).toBe(room.instructor.id);

    const stored = await db.apikey.findUniqueOrThrow({ where: { id } });
    expect(stored).toMatchObject({ userId: room.instructor.id });
    expect(JSON.stringify(stored)).not.toContain(key);
    expect(stored.expiresAt?.getTime()).toBeGreaterThan(Date.now());
  });

  it("can change data with their owner's permissions", async () => {
    const { key } = await createKey();
    const change = await clientWithToken(key).agent.courses.upsert.mutate({
      title: "From a script",
    });
    if (change.dryRun) throw new Error("The change was only previewed");
    expect(
      await db.course.findUnique({ where: { id: change.course.id } }),
    ).toMatchObject({
      title: "From a script",
      createdById: room.instructor.id,
    });
  });

  it("cannot be created by a student or a visitor", async () => {
    for (const visitor of [await signedIn(room.student), new Browser()]) {
      const response = await visitor.auth("/api-key/create", { name: "Mine" });
      expect(response.ok).toBe(false);
    }
    expect(await db.apikey.count({ where: { userId: room.student.id } })).toBe(
      0,
    );
  });

  it("stop working once deleted, expired or altered", async () => {
    const deleted = await createKey();
    await browser.auth("/api-key/delete", { keyId: deleted.id });
    expect(await owner(deleted.key)).toBeNull();

    const expired = await createKey();
    await db.apikey.update({
      where: { id: expired.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await owner(expired.key)).toBeNull();

    const { key } = await createKey();
    expect(
      await owner(`${key.slice(0, -1)}${key.endsWith("a") ? "b" : "a"}`),
    ).toBeNull();
    expect(await owner(key)).toBe(room.instructor.id);
  });

  it("follow their owner's role and status", async () => {
    const { key } = await createKey();
    const create = () =>
      clientWithToken(key).courses.createCourse.mutate({
        title: "New",
        isPublished: false,
      });

    await db.user.update({
      where: { id: room.instructor.id },
      data: { role: "MENTOR" },
    });
    await expect(create()).rejects.toThrow();
    expect(await owner(key)).toBe(room.instructor.id);

    await db.user.update({
      where: { id: room.instructor.id },
      data: { disabledAt: new Date() },
    });
    expect(await owner(key)).toBeNull();
  });

  it("do not make their owner look online", async () => {
    const { key } = await createKey();
    const seen = async () =>
      (await db.user.findUniqueOrThrow({ where: { id: room.mentor.id } }))
        .lastSeen;
    await db.apikey.updateMany({
      where: { userId: room.instructor.id },
      data: { userId: room.mentor.id },
    });
    expect(await owner(key)).toBe(room.mentor.id);
    expect(await seen()).toBeNull();
  });
});

describe("session tokens", () => {
  it("work for programs until the account is disabled", async () => {
    await signedIn(room.student);
    const { token } = await db.session.findFirstOrThrow({
      where: { userId: room.student.id },
    });
    expect(await owner(token)).toBe(room.student.id);
    expect(await owner("not-a-token")).toBeNull();

    const staff = await as(room.instructor);
    await staff.users.disableUser({ id: room.student.id });
    expect(await owner(token)).toBeNull();
  });
});
