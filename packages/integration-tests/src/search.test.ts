import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import {
  createAssignment,
  createClass,
  createClassroom,
  createSubmission,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;

beforeEach(async () => {
  room = await createClassroom();
  await db.class.update({
    where: { id: room.cls.id },
    data: { title: "session-1", createdAt: new Date("2026-01-01") },
  });
});

const find = async (user: TestUser, query: string) =>
  (await as(user)).search.find({ query });
const ids = (rows: { id: string }[]) => rows.map(({ id }) => id);

describe("search", () => {
  it("knows a class by its number, its name and the name on the screen", async () => {
    const second = await createClass(room.course, {
      title: "The 1 event loop",
      createdAt: new Date("2026-01-02"),
    });
    const { student, course, cls } = room;
    expect(ids((await find(student, "Class 2")).classes)).toEqual([second.id]);
    expect(ids((await find(student, "EVENT")).classes)).toEqual([second.id]);
    // The class with this number first, then the one with a 1 in its name.
    const { classes } = await find(student, "1");
    expect(classes).toMatchObject([
      { id: cls.id, number: 1, courseId: course.id, courseTitle: course.title },
      { id: second.id, number: 2 },
    ]);
  });

  it("finds assignments, also those only linked through a class", async () => {
    const { id } = await createAssignment(room.cls, {
      title: "Window functions",
      courseId: null,
    });
    expect((await find(room.student, "window")).assignments).toEqual([
      {
        id,
        title: "Window functions",
        classNumber: 1,
        courseTitle: room.course.title,
      },
    ]);
  });

  it("shows nothing of other courses, or of one that is not open", async () => {
    const { student, mentor, instructor, course } = room;
    const elsewhere = await createClassroom();
    const count = async (user: TestUser) => {
      const [byCourse, byClass] = await Promise.all([
        find(user, course.title),
        find(user, "Class 1"),
      ]);
      return [
        ids(byCourse.courses).includes(course.id),
        byClass.classes.some(({ courseId }) => courseId === course.id),
      ];
    };
    expect(await count(student)).toEqual([true, true]);
    for (const user of [room.outsider, elsewhere.student, elsewhere.mentor]) {
      expect(await count(user)).toEqual([false, false]);
    }
    await db.course.update({
      where: { id: course.id },
      data: { isPublished: false },
    });
    expect(await count(student)).toEqual([false, false]);
    expect(await count(mentor)).toEqual([false, false]);
    expect(await count(instructor)).toEqual([true, true]);
  });

  it("finds people only for those who teach them", async () => {
    const { student, classmate, mentor, instructor, course } = room;
    const people = async (viewer: TestUser, { username }: TestUser) =>
      (await find(viewer, username.toLowerCase())).people;

    expect(await people(instructor, student)).toMatchObject([
      { person: { id: student.id }, courseId: course.id },
    ]);
    expect(await people(instructor, mentor)).toMatchObject([
      { person: { id: mentor.id }, courseId: null },
    ]);
    expect(await people(mentor, student)).toMatchObject([
      { person: { id: student.id }, courseId: course.id },
    ]);
    // Another mentor looks after the classmate.
    expect(await people(mentor, classmate)).toEqual([]);
    expect(await people(student, classmate)).toEqual([]);
    const elsewhere = await createClassroom();
    expect(await people(elsewhere.instructor, student)).toEqual([]);
  });

  it("starts with the classes opened last and the open work", async () => {
    const { student, mentor, course, cls, assignment } = room;
    const start = async (user: TestUser) =>
      (await as(user)).search.toFindAgain();
    let minute = 0;
    const open = async (user: TestUser, { videoId }: { videoId: string }) => {
      const updatedAt = new Date(2026, 0, 5, 10, minute++);
      await db.videoProgress.create({
        data: { userId: user.id, videoId, positionSec: 0, updatedAt },
      });
    };
    expect(await start(student)).toMatchObject({
      classes: [],
      assignments: [{ id: assignment.id, classNumber: 1 }],
    });

    const newer = [];
    for (const day of [2, 3, 4]) {
      newer.push(
        await createClass(course, { createdAt: new Date(2026, 0, day) }),
      );
    }
    for (const item of [cls, ...newer]) await open(student, item);
    await open(mentor, cls);
    await createSubmission(room.enrollment, assignment);
    // Only three, the last first, and nothing that is handed in.
    expect(await start(student)).toMatchObject({
      classes: [...newer].reverse().map(({ id }) => ({ id })),
      assignments: [],
    });
    expect(await start(mentor)).toMatchObject({
      classes: [{ id: cls.id, number: 1 }],
      assignments: [],
    });

    await db.course.update({
      where: { id: course.id },
      data: { isPublished: false },
    });
    expect((await start(student)).classes).toEqual([]);
  });
});
