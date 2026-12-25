import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClass,
  createClassroom,
  createSubmission,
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

const outline = (api = student) =>
  api.studentCourse.outline({ courseId: room.course.id });

describe("the outline of a course", () => {
  it("is closed to people outside the course", async () => {
    await expectDenied(outline(await as(room.outsider)));
  });

  it("names the people and the classes, newest first", async () => {
    const newer = await createClass(room.course, { createdAt: inDays(-2) });
    const { teacher, mentor, students, classes, coming } = await outline();
    expect(teacher.name).toBe(room.instructor.name);
    expect(mentor?.name).toBe(room.mentor.name);
    expect(students).toBe(2);
    expect(classes.map(({ id, number }) => [id, number])).toEqual([
      [newer.id, 2],
      [room.cls.id, 1],
    ]);
    expect(coming).toEqual([]);
  });

  it("keeps a class that has not started apart, without a number", async () => {
    const next = await createClass(room.course);
    await db.class.update({
      where: { id: next.id },
      data: { classType: "LIVE", startTime: inDays(1), endTime: inDays(2) },
    });
    const { classes, coming } = await outline();
    expect(classes).toHaveLength(1);
    expect(coming).toMatchObject([{ id: next.id, number: null, live: false }]);
  });

  it("shows where the own work stands, never someone else's", async () => {
    const marked = await createAssignment(room.cls);
    await createSubmission(room.enrollment, marked, { OTHER: 8 });
    await createSubmission(room.classmateEnrollment, room.assignment, {
      OTHER: 3,
    });
    const { classes, totals } = await outline();
    const status = Object.fromEntries(
      classes[0]!.work.map((item) => [item.id, item.status]),
    );
    expect(status).toEqual({
      [room.assignment.id]: { kind: "todo", started: false },
      [marked.id]: { kind: "marked", score: 8, maxScore: 10 },
    });
    expect(totals).toEqual({
      work: 2,
      todo: 1,
      waiting: 0,
      marked: 1,
      average: 8,
    });
  });

  it("finds work that is linked to the course only through its class", async () => {
    const work = await createAssignment(room.cls, { courseId: null });
    const { classes, totals } = await outline();
    expect(classes[0]?.work.map((item) => item.id)).toContain(work.id);
    expect(totals.work).toBe(2);
  });

  it("calls a student absent only when attendance was taken", async () => {
    expect((await outline()).classes[0]?.attended).toBeNull();
    await db.attendance.create({
      data: {
        username: room.classmate.username,
        classId: room.cls.id,
        attended: true,
        attendedDuration: 50,
      },
    });
    expect((await outline()).classes[0]?.attended).toBe(false);
    const classmate = await as(room.classmate);
    expect((await outline(classmate)).classes[0]?.attended).toEqual({
      minutes: 50,
    });
  });
});
