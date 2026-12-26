import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import {
  createClassroom,
  createSubmission,
  createUser,
  uid,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api["people"];

/** An own password, as somebody has after choosing it. */
const withPassword = (user: { id: string }) =>
  db.account.create({
    data: {
      id: uid(),
      accountId: user.id,
      userId: user.id,
      providerId: "credential",
      password: "hash",
    },
  });

beforeEach(async () => {
  room = await createClassroom();
  await db.account.deleteMany({
    where: { user: { organizationId: room.organization.id } },
  });
  instructor = (await as(room.instructor)).people;
});

describe("everybody in a college", () => {
  it("is there with or without a course", async () => {
    await createUser(room.organization, { role: "ADMIN" });
    const { items, counts } = await instructor.everybody({});
    expect(counts).toEqual({
      all: 6,
      mentors: 2,
      withoutCourse: 1,
      cannotSignIn: 6,
    });
    expect(
      items.find(({ person }) => person.id === room.student.id),
    ).toMatchObject({ role: "STUDENT", courses: [{ id: room.course.id }] });
    const without = await instructor.everybody({ group: "withoutCourse" });
    expect(without.items.map(({ person }) => person.id)).toEqual([
      room.outsider.id,
    ]);
    const search = room.mentor.username.toLowerCase();
    expect(await instructor.everybody({ search })).toMatchObject({
      total: 1,
      counts: { all: 6 },
    });
  });

  it("knows who cannot sign in yet", async () => {
    await withPassword(room.student);
    await withPassword(room.classmate);
    await db.user.update({
      where: { id: room.classmate.id },
      data: { oneTimePasswordUntil: new Date() },
    });
    await db.user.update({
      where: { id: room.outsider.id },
      data: { disabledAt: new Date() },
    });
    const stranger = await createUser(room.organization);
    const people = await instructor.cannotSignIn({});
    const stateOf = (user: { id: string }) =>
      people.find(({ person }) => person.id === user.id)?.hasUnused;
    expect(stateOf(room.student)).toBeUndefined();
    expect(stateOf(room.outsider)).toBeUndefined();
    expect(stateOf(room.classmate)).toBe(true);
    expect(stateOf(room.mentor)).toBe(false);
    expect((await instructor.everybody({})).counts.cannotSignIn).toBe(
      people.length,
    );
    const inCourse = await instructor.cannotSignIn({
      courseId: room.course.id,
    });
    expect(stateOf(stranger)).toBe(false);
    expect(inCourse.map(({ person }) => person.id)).not.toContain(stranger.id);
    expect(inCourse.length).toBeLessThan(people.length);
  });

  it("is closed to mentors, students and other colleges", async () => {
    const other = (await as((await createClassroom()).instructor)).people;
    const { items } = await other.everybody({ limit: 100 });
    expect(items.map(({ person }) => person.id)).not.toContain(room.student.id);
    const { id, username, name } = room.student;
    const row = { row: 1, username: "ANY-1", name: "Any", email: "" };
    await expectDenied(other.one({ username }));
    await expectDenied(other.newPassword({ id }));
    await expectDenied(
      other.save({ id, username, name, email: null, role: "STUDENT" }),
    );
    await expectDenied(other.cannotSignIn({ courseId: room.course.id }));
    for (const user of [room.mentor, room.student]) {
      const { people } = await as(user);
      await expectDenied(people.one({ username }));
      await expectDenied(people.newPassword({ id }));
      await expectDenied(people.everybody({}));
      await expectDenied(people.checkList({ rows: [row] }));
      await expectDenied(people.create({ role: "STUDENT", rows: [row] }));
    }
  });
});

describe("one person", () => {
  it("comes with courses, mentor and what was done there", async () => {
    await createSubmission(room.enrollment, room.assignment);
    const { username } = room.student;
    expect(await instructor.one({ username })).toMatchObject({
      person: { id: room.student.id },
      role: "STUDENT",
      password: "none",
      courses: [
        {
          id: room.course.id,
          mentor: { id: room.mentor.id },
          handedIn: 1,
          work: 1,
        },
      ],
    });
  });

  it("can be changed, but never into somebody else", async () => {
    const { id } = room.student;
    const own = { id, name: "Ananya Rao", role: "STUDENT" as const };
    await instructor.save({ ...own, username: `x${uid()}`, email: null });
    expect(await db.user.findUnique({ where: { id } })).toMatchObject({
      name: "Ananya Rao",
      email: null,
    });
    await expectError(
      instructor.save({ ...own, username: room.mentor.username, email: null }),
      "CONFLICT",
    );
    await expectError(
      instructor.save({
        id: room.instructor.id,
        name: "I",
        username: room.instructor.username,
        email: null,
        role: "STUDENT",
      }),
      "BAD_REQUEST",
    );
  });

  it("gets a new first password, which ends every session", async () => {
    await withPassword(room.student);
    await as(room.student);
    const { id, username } = room.student;
    const { oneTimePassword } = await instructor.newPassword({ id });
    expect(oneTimePassword).toMatch(/^[a-z0-9]{5}-[a-z0-9]{5}$/);
    expect((await instructor.one({ username })).password).toBe("temporary");
    expect(await db.session.count({ where: { userId: id } })).toBe(0);
  });
});

describe("a list of people", () => {
  it("is checked first, then added all at once", async () => {
    const [a, b] = [`n${uid()}`.slice(0, 20), `m${uid()}`.slice(0, 20)];
    const rows = [
      { row: 2, username: a, name: "Divya Pillai", email: "" },
      { row: 3, username: b, name: "Nikhil P", email: `${b}@College.edu` },
    ];
    const known = {
      row: 4,
      username: room.student.username.toLowerCase(),
      name: "",
      email: "",
    };
    expect(await instructor.checkList({ rows: [...rows, known] })).toEqual([
      { kind: "new" },
      { kind: "new" },
      {
        kind: "known",
        person: expect.objectContaining({ id: room.student.id }),
      },
    ]);
    const created = await instructor.create({ role: "STUDENT", rows });
    expect(created).toHaveLength(2);
    expect(
      await db.user.findUnique({ where: { username: b.toUpperCase() } }),
    ).toMatchObject({
      name: "Nikhil P",
      email: `${b}@college.edu`.toLowerCase(),
      organizationId: room.organization.id,
      role: "STUDENT",
    });
    expect((await instructor.everybody({ group: "cannotSignIn" })).total).toBe(
      8,
    );
  });

  it("adds nobody when one of them exists by now", async () => {
    const rows = [
      { row: 2, username: `q${uid()}`.slice(0, 20), name: "New", email: "" },
      { row: 3, username: room.student.username, name: "Old", email: "" },
    ];
    await expectError(instructor.create({ role: "STUDENT", rows }), "CONFLICT");
    expect((await instructor.everybody({})).counts.all).toBe(6);
  });
});
