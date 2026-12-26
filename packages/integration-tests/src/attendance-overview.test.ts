import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import { expectDenied } from "./harness/expect";
import {
  createClass,
  createClassroom,
  createCourse,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

const DAY = 24 * 60 * 60_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

let room: Classroom;

beforeEach(async () => {
  room = await createClassroom();
  await db.class.update({
    where: { id: room.cls.id },
    data: { createdAt: daysAgo(20), title: "First" },
  });
  await joinedAt(room.student, 100);
  await joinedAt(room.classmate, 100);
});

const joinedAt = (user: TestUser, days: number) =>
  db.enrolledUsers.updateMany({
    where: { username: user.username },
    data: { startDate: daysAgo(days) },
  });

const held = (days: number, title = `Held ${days} days ago`) =>
  createClass(room.course, { createdAt: daysAgo(days), title });

const record = (
  user: TestUser,
  cls: { id: string },
  minutes: number,
  presentFrom = 40,
) =>
  db.attendance.create({
    data: {
      username: user.username,
      classId: cls.id,
      attended: minutes >= presentFrom,
      attendedDuration: minutes,
    },
  });

describe("the attendance overview", () => {
  const overviewOf = async (user: TestUser) =>
    (await as(user)).attendances.overview();

  it("tells a class without a report from one where nobody came", async () => {
    const second = await held(10, "Second");
    const third = await held(5, "Third");
    await held(-5, "Tomorrow");
    await record(room.student, room.cls, 60);
    await record(room.classmate, room.cls, 10);
    const instructor = await as(room.instructor);
    const open = (...names: string[]) =>
      names.map((name) => ({
        name,
        joins: [{ name, minutes: 30, from: null, to: null }],
      }));
    await instructor.attendances.saveReport({
      classId: second.id,
      presentFrom: 30,
      people: [],
      open: open("Someone", "iPhone"),
    });
    await instructor.attendances.saveReport({
      classId: third.id,
      presentFrom: 45,
      people: [],
      open: open("iphone"),
    });

    expect(await overviewOf(room.instructor)).toMatchObject({
      courses: [
        {
          id: room.course.id,
          students: 2,
          classes: [
            { title: "Third", number: 3, recorded: 0 },
            {
              title: "Second",
              number: 2,
              recorded: 0,
              report: {
                by: room.instructor.username,
                presentFrom: 30,
                openNames: 2,
              },
            },
            {
              title: "First",
              number: 1,
              recorded: 2,
              present: 1,
              early: 1,
              report: null,
            },
          ],
        },
      ],
      // Anybody can be "iPhone", so each class asks for itself.
      openNames: { names: 3, classes: 2, first: ["iphone", "Someone"] },
    });
  });

  it("puts the classes that nobody added a report for in the menu", async () => {
    const second = await held(10, "Second");
    await held(5, "Third");
    await held(-5, "Tomorrow");
    await record(room.student, room.cls, 60);
    const instructor = await as(room.instructor);
    const waiting = () => instructor.menu.staff();
    expect(await waiting()).toMatchObject({ toMark: 0, withoutAttendance: 2 });

    const name = "Someone";
    await instructor.attendances.saveReport({
      classId: second.id,
      presentFrom: 30,
      people: [],
      open: [{ name, joins: [{ name, minutes: 30, from: null, to: null }] }],
    });
    expect(await waiting()).toMatchObject({ toMark: 0, withoutAttendance: 1 });
    const mentor = await as(room.mentor);
    expect(await mentor.menu.staff()).toMatchObject({ withoutAttendance: 0 });
    await expectDenied((await as(room.student)).menu.staff());
  });

  it("counts only the own students for a mentor", async () => {
    await record(room.student, room.cls, 60);
    await record(room.classmate, room.cls, 60);
    expect(await overviewOf(room.mentor)).toMatchObject({
      courses: [
        { students: 1, classes: [{ recorded: 1, present: 1, early: 0 }] },
      ],
      openNames: null,
    });
  });

  it("has the courses of the viewer only", async () => {
    const other = await createClassroom();
    const second = await createCourse(room.instructor);
    const idsOf = async (user: TestUser) =>
      (await overviewOf(user)).courses.map(({ id }) => id).sort();
    expect(await idsOf(room.instructor)).toEqual(
      [room.course.id, second.id].sort(),
    );
    expect(await idsOf(other.instructor)).toEqual([other.course.id]);
    expect(await idsOf(other.mentor)).toEqual([other.course.id]);
    await expectDenied(overviewOf(room.student));
  });
});

describe("the students of a course by attendance", () => {
  const list = async (
    user: TestUser,
    input: { filter?: "missedLast3" | "atLeast75"; search?: string } = {},
  ) =>
    (await as(user)).attendances.students({
      courseId: room.course.id,
      ...input,
    });

  it("counts only classes whose attendance was taken", async () => {
    const [second, third, , fifth] = await Promise.all(
      [15, 12, 9, 6].map((days) => held(days)),
    );
    await record(room.student, room.cls, 60);
    await record(room.classmate, room.cls, 60);
    await record(room.student, second!, 20);
    await record(room.student, third!, 60);
    await record(room.student, fifth!, 60);

    expect(await list(room.instructor)).toMatchObject({
      items: [
        {
          id: room.classmate.id,
          username: room.classmate.username,
          attended: 1,
          held: 4,
          last: ["THERE", "AWAY", "AWAY", "AWAY"],
          missedInARow: 3,
        },
        {
          username: room.student.username,
          attended: 3,
          held: 4,
          last: ["THERE", "EARLY", "THERE", "THERE"],
          missedInARow: 0,
        },
      ],
      total: 2,
      counts: { all: 2, missedLast3: 1, atLeast75: 1 },
    });
    const names = async (filter: "missedLast3" | "atLeast75") =>
      (await list(room.instructor, { filter })).items.map(
        ({ username }) => username,
      );
    expect(await names("missedLast3")).toEqual([room.classmate.username]);
    expect(await names("atLeast75")).toEqual([room.student.username]);
  });

  it("starts when a student joined, or was there for the first time", async () => {
    const [second, third] = await Promise.all([
      held(15, "Second"),
      held(5, "Third"),
    ]);
    const late = await createUser(room.organization);
    await enroll(late, room.course, room.mentor);
    await joinedAt(late, 7);
    const imported = await createUser(room.organization);
    await enroll(imported, room.course, room.mentor);
    await joinedAt(imported, 1);
    for (const cls of [room.cls, second, third])
      await record(room.student, cls, 60);
    await record(imported, second, 60);

    const { items } = await list(room.instructor);
    const of = ({ username }: TestUser) => {
      const row = items.find((item) => item.username === username);
      return row && [row.attended, row.held, row.last];
    };
    expect(of(late)).toEqual([0, 1, ["AWAY"]]);
    expect(of(imported)).toEqual([1, 2, ["THERE", "AWAY"]]);
    expect(of(room.student)?.slice(0, 2)).toEqual([3, 3]);
  });

  it("never counts a missing report against a student", async () => {
    await held(3);
    expect(await list(room.instructor)).toMatchObject({
      items: [
        { attended: 0, held: 0, last: [], missedInARow: 0 },
        { attended: 0, held: 0 },
      ],
      counts: { all: 2, missedLast3: 0, atLeast75: 0 },
    });
  });

  it("shows a mentor the own students, and nobody else any", async () => {
    await record(room.student, room.cls, 60);
    const { items, counts } = await list(room.mentor);
    expect(items.map(({ username }) => username)).toEqual([
      room.student.username,
    ]);
    expect(counts.all).toBe(1);
    const other = await createClassroom();
    for (const user of [room.student, other.instructor, other.mentor])
      await expectDenied(list(user));
  });

  it("finds a student by name or roll number", async () => {
    const { username } = room.classmate;
    const found = await list(room.instructor, {
      search: username.toLowerCase(),
    });
    expect(found).toMatchObject({
      items: [{ username }],
      counts: { all: 1 },
    });
    expect((await list(room.instructor, { search: "%" })).total).toBe(0);
  });
});
