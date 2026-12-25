import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import {
  createAssignment,
  createClass,
  createClassroom,
  createCourse,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);

let room: Classroom;
let student: Api;

beforeEach(async () => {
  room = await createClassroom();
  await db.class.update({
    where: { id: room.cls.id },
    data: { createdAt: inDays(-30) },
  });
  student = await as(room.student);
});

async function home(api = student) {
  const data = await api.home.student();
  if (!("severalCourses" in data)) throw new Error("not in a course");
  return data;
}

describe("the home page of a student", () => {
  it("welcomes a student without a course", async () => {
    const api = await as(await createUser(room.organization));
    expect(await api.home.student()).toEqual({ banner: { kind: "no-course" } });
  });

  it("waits for the first class of a new course", async () => {
    const newcomer = await createUser(room.organization);
    const course = await createCourse(room.instructor);
    await enroll(newcomer, course);
    const { banner, work, classes } = await home(await as(newcomer));
    expect(banner).toMatchObject({
      kind: "no-class",
      course: { id: course.id },
      teacher: { name: room.instructor.name },
    });
    expect(work).toEqual({ open: 0, total: 0 });
    expect(classes).toEqual([]);
  });

  it("puts the newest class on the banner and numbers the others", async () => {
    await createClass(room.course, { title: "Old", createdAt: inDays(-90) });
    await createClass(room.course, { title: "Newest", createdAt: inDays(-1) });
    const { banner, classes, severalCourses } = await home();
    const total = await db.class.count({ where: { courseId: room.course.id } });
    expect(severalCourses).toBe(false);
    expect(banner).toMatchObject({
      kind: "class",
      class: { title: "Newest", number: total, hasVideo: true, live: false },
    });
    expect(classes.map((item) => item.number)).toEqual(
      Array.from({ length: total - 1 }, (_, i) => total - 1 - i),
    );
  });

  it("lists open work, coming dates first, and drops what is handed in", async () => {
    await db.attachment.deleteMany({ where: { courseId: room.course.id } });
    const add = (title: string, dueDate?: Date) =>
      createAssignment(room.cls, { title, dueDate });
    await add("no date");
    await add("missed long ago", inDays(-60));
    await add("missed yesterday", inDays(-1));
    await add("next week", inDays(7));
    const done = await add("done", inDays(1));
    await createSubmission(room.enrollment, done);

    const { toHandIn, work, banner } = await home();
    expect(toHandIn.map((item) => item.title)).toEqual([
      "next week",
      "missed yesterday",
      "no date",
    ]);
    expect(work).toEqual({ open: 4, total: 5 });
    expect(banner).toMatchObject({ progress: { done: 1, total: 5 } });
  });

  it("shows the newest mark and who gave it", async () => {
    const assignment = await createAssignment(room.cls, { title: "Cart" });
    await createSubmission(room.enrollment, assignment, {
      STYLING: 7,
      OTHER: 9,
    });
    const { mark } = await home();
    expect(mark).toMatchObject({
      assignment: { title: "Cart" },
      score: 16,
      text: null,
      by: { name: room.mentor.name, isMentor: true },
    });
  });

  it("shows nothing of another student", async () => {
    const other = await createUser(room.organization);
    const enrolled = await enroll(other, room.course, room.mentor);
    await createSubmission(enrolled, room.assignment, { OTHER: 3 });
    const { mark, work } = await home();
    expect(mark).toBeNull();
    expect(work.open).toBe(work.total);
  });
});
