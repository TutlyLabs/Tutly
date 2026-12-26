import { beforeEach, describe, expect, it } from "vitest";

import type { Prisma } from "@tutly/db";
import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import { addClass, createRoom, DAY } from "./harness/course";
import { expectDenied, expectError } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createCourse,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { anonymous, as } from "./harness/session";

const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

let room: Awaited<ReturnType<typeof createRoom>>;
beforeEach(async () => {
  room = await createRoom();
});

const listOf = async (user: TestUser) => (await as(user)).studentWork.list();
const oneOf = async (user: TestUser, assignmentId: string) =>
  (await as(user)).studentWork.one({ assignmentId });

async function give(
  title: string,
  days: number,
  data: Partial<Prisma.AttachmentUncheckedCreateInput> = {},
) {
  const cls = await addClass(room.course, daysAgo(days), {
    title: `session-${100 - days}`,
  });
  return createAssignment(cls, { title, createdAt: daysAgo(days), ...data });
}

async function handIn(work: { id: string }, days: number, marks = {}) {
  const { id } = await createSubmission(room.enrollment, work, marks);
  return db.submission.update({
    where: { id },
    data: { submissionDate: daysAgo(days) },
  });
}

describe("the assignments of a student", () => {
  it("lists what is to do, what waits and what is marked", async () => {
    await give("Old and open", 40);
    await give("New and open", 3);
    await give("Due", 60, { dueDate: new Date(Date.now() + DAY) });
    await handIn(await give("Waits longer", 30), 20);
    await handIn(await give("Waits", 29), 10);
    await handIn(await give("Marked", 50), 45, { OTHER: 8 });
    const own = await listOf(room.student);

    expect(own.items.map(({ title }) => title)).toEqual([
      "Due",
      "New and open",
      "Old and open",
      "Waits",
      "Waits longer",
      "Marked",
    ]);
    expect(own.items[1]).toMatchObject({
      courseId: room.course.id,
      classNumber: 97,
      status: { kind: "todo", started: false },
      handedInAt: null,
      tests: null,
    });
    expect(own.items[5]).toMatchObject({
      status: { kind: "marked", score: 8, maxScore: 10 },
      markedAt: expect.any(Date),
    });
    expect(own.courses).toEqual([
      { id: room.course.id, title: room.course.title, work: 6, handedIn: 3 },
    ]);
    expect(own.average).toBe(8);
    const { openWork } = await (await as(room.student)).menu.student();
    expect(openWork).toBe(3);
  });

  it("leaves nothing to do in a course that is over", async () => {
    await give("In the running course", 3);
    const over = await createCourse(room.instructor);
    await db.course.update({
      where: { id: over.id },
      data: { endDate: daysAgo(1) },
    });
    const enrollment = await enroll(room.student, over);
    const cls = await addClass(over, daysAgo(80));
    await createAssignment(cls, { title: "Never done" });
    const done = await createAssignment(cls, { title: "Done" });
    await createSubmission(enrollment, done, { OTHER: 6 });

    const api = await as(room.student);
    const { items } = await api.studentWork.list();
    expect(items.map(({ title }) => title)).toEqual([
      "In the running course",
      "Done",
    ]);
    expect(await api.menu.student()).toMatchObject({ openWork: 1 });
  });

  it("is empty for somebody without a course", async () => {
    const user = await createUser(room.organization);
    expect(await listOf(user)).toEqual({
      courses: [],
      items: [],
      average: null,
    });
  });
});

describe("one assignment", () => {
  it("has the marks in two parts, and the words of the mentor once", async () => {
    const work = await give("Assignment 8", 12, {
      maxSubmissions: 2,
      testNames: { topics: [], tests: ["adds an item"] },
      sandboxTemplate: JSON.stringify({
        files: { "/__hidden__/a.test.ts": "" },
      }),
    });
    await handIn(work, 9);
    const last = await handIn(work, 4, { OTHER: 7, STYLING: 9 });
    await db.point.create({
      data: {
        submissionId: last.id,
        category: "TESTS",
        score: 4,
        maxScore: 6,
        source: "runner-orchestrator",
        feedback: "Some tests failed.",
      },
    });
    await db.submission.update({
      where: { id: last.id },
      data: { overallFeedback: "Good start." },
    });
    await db.submissionReview.create({
      data: {
        submissionId: last.id,
        assignmentId: work.id,
        reviewerId: room.mentor.id,
        feedback: "Good start.",
        status: "REVIEWED",
        reviewedAt: daysAgo(1),
      },
    });
    const next = await give("Assignment 9", 2);
    const waiting = await give("Assignment 7", 20);
    await handIn(waiting, 15);

    const one = await oneOf(room.student, work.id);
    expect(one).toMatchObject({
      title: "Assignment 8",
      class: { number: 88, title: "session-88", hasRecording: true },
      mentor: { id: room.mentor.id },
      maxAttempts: 2,
      hasProject: true,
      testNames: ["adds an item"],
      next: { id: next.id },
      alsoWaiting: [{ id: waiting.id }],
    });
    expect(one.attempts).toHaveLength(2);
    expect(one.attempts[0]).toMatchObject({
      id: last.id,
      marks: {
        score: 20,
        maxScore: 26,
        by: { id: room.mentor.id, name: room.mentor.name },
        tests: { score: 4, maxScore: 6 },
        mentor: { score: 16, maxScore: 20 },
      },
      words: ["Good start."],
    });
    expect(one.attempts[1]).toMatchObject({ marks: null, words: [] });
    expect(JSON.stringify(one)).not.toContain("__hidden__");
  });

  it("names the work in progress until it is handed in", async () => {
    const work = await give("Assignment 8", 12);
    const { id } = await handIn(work, 1);
    await db.submission.update({
      where: { id },
      data: { status: "IN_PROGRESS" },
    });
    expect(await oneOf(room.student, work.id)).toMatchObject({
      hasStarted: true,
      draftId: id,
      attempts: [],
    });
    await db.submission.update({
      where: { id },
      data: { status: "SUBMITTED" },
    });
    expect(await oneOf(room.student, work.id)).toMatchObject({ draftId: null });
  });

  it("shows nobody the work of a classmate", async () => {
    const work = await give("Assignment 8", 12);
    await handIn(work, 4, { OTHER: 3 });
    const { attempts, hasStarted } = await oneOf(room.classmate, work.id);
    expect({ attempts, hasStarted }).toEqual({
      attempts: [],
      hasStarted: false,
    });
  });

  it("is only for students of the course", async () => {
    const work = await give("Assignment 8", 12);
    const elsewhere = await createClassroom();
    await expectError(oneOf(elsewhere.student, work.id), "NOT_FOUND");
    const { studentWork } = await anonymous();
    await expectDenied(studentWork.list());
  });
});
