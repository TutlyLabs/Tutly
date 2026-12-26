import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Api } from "./harness/session";
import { addClass, attend, createRoom, DAY } from "./harness/course";
import { expectDenied, expectError } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createSubmission,
} from "./harness/factories";
import { as } from "./harness/session";

const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

let room: Awaited<ReturnType<typeof createRoom>>;
let courseId: string;
let instructor: Api["marks"];

const midTerm = {
  name: "Mid-term 1",
  outOf: 30,
  date: "2026-10-09",
  isOpen: false,
};

beforeEach(async () => {
  room = await createRoom();
  courseId = room.course.id;
  instructor = (await as(room.instructor)).marks;
});

const bookOf = async (api: Api["marks"]) => {
  const book = await api.book({ courseId });
  return {
    ...book,
    of: (user: { id: string }) =>
      book.students.find(({ person }) => person.id === user.id),
  };
};

describe("the marks book", () => {
  it("has typed marks beside work in Tutly and attendance", async () => {
    const cls = await addClass(room.course, daysAgo(3));
    await attend(room.student, cls);
    const work = await createAssignment(cls);
    await createSubmission(room.enrollment, work);
    const { id: columnId } = await instructor.saveColumn({
      courseId,
      ...midTerm,
    });
    await instructor.set({
      courseId,
      columnId,
      marks: [
        { username: room.student.username, score: 24.5 },
        { username: room.classmate.username, score: null },
      ],
    });
    const book = await bookOf(instructor);
    expect(book).toMatchObject({
      canType: true,
      hasWork: true,
      hasAttendance: true,
      columns: [{ id: columnId, name: "Mid-term 1", outOf: 30 }],
    });
    expect(book.of(room.student)).toMatchObject({
      marks: { [columnId]: { score: 24.5 } },
      work: { average: null, waiting: 1 },
      attendance: 100,
    });
    expect(book.of(room.classmate)).toMatchObject({
      marks: { [columnId]: { score: null } },
      work: { waiting: 0 },
      attendance: 0,
    });

    await instructor.set({
      courseId,
      columnId,
      marks: [{ username: room.student.username }],
    });
    expect((await bookOf(instructor)).of(room.student)?.marks).toEqual({});
  });

  it("stores all marks of a list, or none", async () => {
    const { id: columnId } = await instructor.saveColumn({
      courseId,
      ...midTerm,
    });
    const good = { username: room.student.username, score: 20 };
    const wrong = [
      [{ username: room.classmate.username, score: 34 }, "BAD_REQUEST"],
      [{ username: room.outsider.username, score: 20 }, "NOT_FOUND"],
    ] as const;
    for (const [bad, code] of wrong) {
      await expectError(
        instructor.set({ courseId, columnId, marks: [good, bad] }),
        code,
      );
    }
    expect(await db.typedMark.count({ where: { courseId } })).toBe(0);
  });

  it("keeps the names of columns apart, and the maximum above the marks", async () => {
    const { id } = await instructor.saveColumn({ courseId, ...midTerm });
    await expectError(
      instructor.saveColumn({ courseId, ...midTerm, name: "mid-term 1" }),
      "CONFLICT",
    );
    await instructor.set({
      courseId,
      columnId: id,
      marks: [{ username: room.student.username, score: 28 }],
    });
    await expectError(
      instructor.saveColumn({ courseId, ...midTerm, id, outOf: 20 }),
      "CONFLICT",
    );
    await instructor.saveColumn({ courseId, ...midTerm, id, outOf: 28 });
    expect(await instructor.deleteColumn({ courseId, columnId: id })).toEqual({
      deleted: 1,
    });
    expect((await instructor.book({ courseId })).columns).toEqual([]);
  });

  it("changes nothing while a stored column cannot be read", async () => {
    const { id: columnId } = await instructor.saveColumn({
      courseId,
      ...midTerm,
    });
    await instructor.set({
      courseId,
      columnId,
      marks: [{ username: room.student.username, score: 24 }],
    });
    const broken = [
      { id: columnId, ...midTerm },
      { id: "viva", outOf: "ten" },
    ];
    await db.course.update({
      where: { id: courseId },
      data: { markColumns: broken },
    });
    await expectError(
      instructor.saveColumn({ courseId, ...midTerm, name: "Viva" }),
      "PRECONDITION_FAILED",
    );
    await expectError(
      instructor.deleteColumn({ courseId, columnId }),
      "PRECONDITION_FAILED",
    );
    expect(
      await db.course.findUnique({
        where: { id: courseId },
        select: { markColumns: true, typedMarks: { select: { score: true } } },
      }),
    ).toEqual({ markColumns: broken, typedMarks: [{ score: 24 }] });
  });

  it("never sends the columns with a course", async () => {
    await instructor.saveColumn({ courseId, ...midTerm, name: "Secret viva" });
    for (const user of [room.student, room.instructor]) {
      const api = await as(user);
      const answers = JSON.stringify(
        await Promise.all([
          api.courses.getEnrolledCourses(),
          api.classes.getClassesByCourseId({ courseId }),
        ]),
      );
      expect(answers).toContain(courseId);
      expect(answers).not.toContain("markColumns");
      expect(answers).not.toContain("Secret viva");
    }
  });

  it("keeps an account with typed marks, and says so", async () => {
    const { id: columnId } = await instructor.saveColumn({
      courseId,
      ...midTerm,
    });
    await instructor.set({
      courseId,
      columnId,
      marks: [{ username: room.classmate.username, score: 24 }],
    });
    await db.enrolledUsers.deleteMany({
      where: { username: room.classmate.username },
    });
    await expect(
      (await as(room.instructor)).users.deleteUser({ id: room.classmate.id }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("1 typed mark") as string,
    });
  });

  it("shows a student only the own marks, once the column is open", async () => {
    const { id: columnId } = await instructor.saveColumn({
      courseId,
      ...midTerm,
    });
    await instructor.set({
      courseId,
      columnId,
      marks: [
        { username: room.student.username, score: 24 },
        { username: room.classmate.username, score: 12 },
      ],
    });
    const student = (await as(room.student)).marks;
    expect(await student.own({ courseId })).toEqual([]);
    await instructor.saveColumn({
      courseId,
      ...midTerm,
      id: columnId,
      isOpen: true,
    });
    expect(await student.own({ courseId })).toEqual([
      {
        id: columnId,
        name: "Mid-term 1",
        outOf: 30,
        date: "2026-10-09",
        score: 24,
        typedBy: expect.objectContaining({ id: room.instructor.id }),
      },
    ]);
  });

  it("lets a mentor read the own group and type nothing", async () => {
    const { id: columnId } = await instructor.saveColumn({
      courseId,
      ...midTerm,
    });
    const mentor = (await as(room.mentor)).marks;
    const book = await mentor.book({ courseId });
    expect(book.canType).toBe(false);
    expect(book.students.map(({ person }) => person.id)).toEqual([
      room.student.id,
    ]);
    const marks = [{ username: room.student.username, score: 30 }];
    await expectDenied(mentor.set({ courseId, columnId, marks }));
    await expectDenied(mentor.saveColumn({ courseId, ...midTerm, name: "x" }));
    await expectDenied(mentor.deleteColumn({ courseId, columnId }));
  });

  it("is closed to students and to other colleges", async () => {
    const student = (await as(room.student)).marks;
    const elsewhere = (await as((await createClassroom()).instructor)).marks;
    for (const api of [student, elsewhere]) {
      await expectDenied(api.book({ courseId }));
      await expectDenied(api.saveColumn({ courseId, ...midTerm }));
    }
    await expectDenied(elsewhere.own({ courseId }));
  });
});
