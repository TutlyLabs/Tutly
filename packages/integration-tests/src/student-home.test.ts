import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Prisma } from "@tutly/db";
import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import {
  addClass,
  addLive,
  ago,
  attend,
  createRoom,
  DAY,
  inFuture,
  joined,
  MINUTE,
  NOW,
} from "./harness/course";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createCourse,
  createOrganization,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

type Room = Awaited<ReturnType<typeof createRoom>>;

let room: Room;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  room = await createRoom();
});
afterEach(() => {
  vi.useRealTimers();
});

const homeOf = async (user: TestUser, courseId?: string) =>
  (await as(user)).home.student(courseId ? { courseId } : undefined);
const latelyOf = async (user: TestUser) =>
  (await as(user)).home.lately({ courseId: room.course.id });

const add = (days: number, title: string, video = {}) =>
  addClass(room.course, ago(days * DAY), { title }, video);

const open = (user: TestUser, cls: { videoId: string }) =>
  db.videoProgress.create({
    data: { userId: user.id, videoId: cls.videoId, positionSec: 0 },
  });

const give = (
  cls: { id: string; courseId: string | null },
  title: string,
  days: number,
  data: Partial<Prisma.AttachmentUncheckedCreateInput> = {},
) => createAssignment(cls, { title, createdAt: ago(days * DAY), ...data });

const run = (
  submission: { id: string; attachmentId: string },
  passed: number,
  total: number,
  at = NOW,
  data: Partial<Prisma.SubmissionTestRunUncheckedCreateInput> = {},
) =>
  db.submissionTestRun.create({
    data: {
      submissionId: submission.id,
      assignmentId: submission.attachmentId,
      visiblePassed: passed,
      visibleTotal: total,
      hiddenTotal: 9,
      createdAt: at,
      ...data,
    },
  });

/** Handed in, and with points marked by the mentor. */
async function handIn(work: { id: string }, days: number, points = {}) {
  const { id } = await createSubmission(room.enrollment, work, points);
  return db.submission.update({
    where: { id },
    data: { submissionDate: ago(days * DAY) },
  });
}

describe("the home of a student", () => {
  it("is empty without a course", async () => {
    const student = await createUser(await createOrganization());
    expect(await homeOf(student)).toEqual({
      courses: [],
      course: null,
      teacher: null,
      mentor: null,
      isNew: true,
      usesCode: false,
      classCount: 0,
      watch: [],
      todo: [],
      openWork: 0,
      totals: { handedIn: 0, work: 0, attended: 0, held: 0, average: null },
    });
  });

  it("starts somebody new at the first class", async () => {
    for (const n of [1, 2, 3, 4]) await add(50 - n, `session-${n}`);
    await attend(room.classmate, await add(1, "session-5"));
    expect(await homeOf(room.student)).toMatchObject({
      course: { id: room.course.id, title: room.course.title },
      teacher: { id: room.instructor.id, name: room.instructor.name },
      mentor: { id: room.mentor.id, username: room.mentor.username },
      isNew: true,
      classCount: 5,
      watch: [
        { number: 1, tag: null },
        { number: 2, tag: null },
        { number: 3, tag: null },
      ],
    });
  });

  it("shows the new class, then the missed ones, with their numbers", async () => {
    const was = await add(30, "session-48");
    const missed = await add(20, "Local storage");
    const seen = await add(12, "session-50");
    const between = await add(10, "Your questions");
    const noVideo = await add(9, "session-51", { videoLink: null });
    const latest = await add(2, "The event loop");
    await add(-3, "session-53");
    for (const cls of [was, missed, seen, between, noVideo])
      await attend(room.classmate, cls);
    await attend(room.student, was);
    await open(room.student, seen);
    await attend(room.student, between);

    const home = await homeOf(room.student);
    expect(home.watch).toEqual([
      {
        id: latest.id,
        number: 52,
        title: "The event loop",
        heldAt: ago(2 * DAY),
        tag: "NEW",
        isLive: false,
        hasRecording: true,
        countsForDay: true,
      },
      expect.objectContaining({ id: missed.id, number: 49, tag: "MISSED" }),
      expect.objectContaining({
        id: noVideo.id,
        tag: null,
        hasRecording: false,
      }),
    ]);
    expect(home).toMatchObject({
      isNew: false,
      classCount: 6,
      totals: { attended: 2, held: 5 },
    });

    await open(room.student, latest);
    expect((await homeOf(room.student)).watch.map(({ id }) => id)).toEqual([
      missed.id,
      latest.id,
      noVideo.id,
    ]);
  });

  it("counts attendance like the attendance pages do", async () => {
    await joined(room.student, ago(15 * DAY));
    for (const days of [40, 30, 14, 7]) {
      const cls = await add(days, `Held ${days}`);
      await attend(room.classmate, cls);
      if (days === 14) await attend(room.student, cls);
    }
    await add(1, "No report yet");
    const { totals, watch } = await homeOf(room.student);
    const { items } = await (
      await as(room.instructor)
    ).attendances.students({ courseId: room.course.id });
    const own = items.find(({ id }) => id === room.student.id)!;
    expect(totals).toMatchObject({ attended: 1, held: 2 });
    expect(own).toMatchObject({ attended: 1, held: 2 });
    expect(watch.map(({ title, tag }) => [title, tag])).toEqual([
      ["No report yet", "NEW"],
      ["Held 7", "MISSED"],
      ["Held 14", null],
    ]);
  });

  it("has a running class on top", async () => {
    await add(1, "Yesterday");
    const live = await addLive(room.course, ago(10 * MINUTE));
    await addLive(room.course, inFuture(DAY));
    const { watch, classCount } = await homeOf(room.student);
    expect(watch[0]).toMatchObject({
      id: live.id,
      isLive: true,
      hasRecording: false,
    });
    expect(classCount).toBe(2);
  });

  it("lists what to do, and where the student stands", async () => {
    const first = await add(40, "session-1");
    const second = await add(20, "session-2");
    const done = await give(first, "Done", 40);
    const marked = await give(first, "Marked", 39);
    const older = await give(first, "Older", 38);
    const begun = await give(second, "Begun", 20);
    const due = await give(first, "Due", 37, { dueDate: inFuture(DAY) });
    await give(first, "Late", 36, { dueDate: ago(DAY) });
    await handIn(done, 5);
    await handIn(marked, 4, { OTHER: 8 });
    const draft = await createSubmission(room.enrollment, begun);
    await db.submission.update({
      where: { id: draft.id },
      data: { status: "IN_PROGRESS" },
    });
    const attempt = { id: draft.id, attachmentId: begun.id };
    await run(attempt, 1, 5, ago(2 * DAY));
    await run(attempt, 3, 5, ago(DAY));

    const { todo, openWork, totals, isNew } = await homeOf(room.student);
    expect(todo).toEqual([
      {
        id: due.id,
        title: "Due",
        classNumber: 1,
        addedAt: ago(37 * DAY),
        dueDate: inFuture(DAY),
        hasStarted: false,
        tests: null,
      },
      expect.objectContaining({
        id: begun.id,
        classNumber: 2,
        hasStarted: true,
        tests: { passed: 3, total: 5 },
      }),
      expect.objectContaining({ classNumber: 1, hasStarted: false }),
    ]);
    expect(todo.map(({ id }) => id)).not.toContain(done.id);
    expect(older.id).toBeTruthy();
    expect({ openWork, isNew }).toEqual({ openWork: 4, isNew: false });
    expect(totals).toMatchObject({ handedIn: 2, work: 6, average: 8 });

    // From before hidden tests were kept apart, so its counts are not sure.
    const results = [{ title: "/app.test.ts > adds", passed: true }];
    await run(attempt, 4, 5, NOW, { outputSummary: { results } });
    const again = await homeOf(room.student);
    expect(again.todo.find(({ id }) => id === begun.id)?.tests).toBeNull();
  });

  it("opens the newest running course, or the one that was chosen", async () => {
    const next = await createCourse(room.instructor);
    await db.course.update({
      where: { id: next.id },
      data: { createdAt: inFuture(DAY), isPublished: true },
    });
    await enroll(room.student, next, room.otherMentor);
    const home = await homeOf(room.student);
    expect(home.course?.id).toBe(next.id);
    expect(home.mentor?.id).toBe(room.otherMentor.id);
    expect(home.courses.map(({ id }) => id)).toEqual([next.id, room.course.id]);
    expect((await homeOf(room.student, room.course.id)).course?.id).toBe(
      room.course.id,
    );

    await db.course.update({
      where: { id: next.id },
      data: { endDate: ago(DAY) },
    });
    expect((await homeOf(room.student)).courses).toHaveLength(1);
    const past = await homeOf(room.student, next.id);
    expect(past.courses.map(({ id }) => id)).toEqual([room.course.id, next.id]);
  });

  it("is closed for a course of others", async () => {
    const other = await createClassroom();
    await expectDenied(homeOf(room.student, other.course.id));
    const { home } = await as(other.student);
    await expectDenied(home.lately({ courseId: room.course.id }));
  });
});

describe("lately", () => {
  const mark = async (
    work: { id: string },
    days: number,
    reviewer: TestUser,
  ) => {
    const submission = await handIn(work, days + 1, { OTHER: 9 });
    await db.submissionReview.create({
      data: {
        submissionId: submission.id,
        assignmentId: work.id,
        status: "REVIEWED",
        reviewerId: reviewer.id,
        reviewedAt: ago(days * DAY),
      },
    });
    return submission;
  };
  const say = async (
    type: "DIRECT" | "COURSE",
    from: TestUser,
    content: string,
    days: number,
    courseId: string | null = null,
  ) => {
    const group = await db.chatGroup.create({
      data: {
        name: "Group",
        type,
        courseId,
        createdById: from.id,
        members: {
          create: [{ userId: from.id }, { userId: room.student.id }],
        },
      },
    });
    await db.message.create({
      data: {
        groupId: group.id,
        senderId: from.id,
        content,
        createdAt: ago(days * DAY),
      },
    });
    return group;
  };

  it("is what happened, the latest first, and nothing twice", async () => {
    const old = await add(13, "session-1");
    for (const n of [2, 3, 4]) await add(6 - n, `session-${n}`);
    const work = await give(old, "Assignment 1", 13);
    await run(await mark(work, 1, room.mentor), 4, 6);
    const chat = await say("DIRECT", room.mentor, "  Well\ndone ", 4);

    const home = await homeOf(room.student);
    expect(home.watch.map(({ number }) => number)).toEqual([4, 3, 2]);
    expect(await latelyOf(room.student)).toEqual([
      {
        kind: "MARKED",
        at: ago(DAY),
        work: { id: work.id, title: "Assignment 1" },
        score: 9,
        maxScore: 10,
        by: room.mentor.name,
      },
      {
        kind: "HANDED_IN",
        at: ago(2 * DAY),
        work: { id: work.id, title: "Assignment 1" },
        tests: { passed: 4, total: 6 },
        mark: { score: 9, maxScore: 10 },
      },
      expect.objectContaining({
        kind: "WROTE",
        text: "Well done",
        groupId: chat.id,
        person: expect.objectContaining({ id: room.mentor.id }) as object,
      }),
      {
        kind: "CLASS",
        at: ago(13 * DAY),
        class: {
          id: old.id,
          number: 1,
          title: "session-1",
          hasRecording: true,
        },
      },
    ]);
  });

  it("does not take points of the test runner for a mark", async () => {
    const work = await give(await add(30, "Old"), "Checked", 30);
    const { id } = await handIn(work, 1);
    await db.point.create({
      data: {
        submissionId: id,
        category: "TESTS",
        score: 7,
        maxScore: 10,
        source: "runner-orchestrator",
      },
    });
    expect(await latelyOf(room.student)).toMatchObject([
      { kind: "HANDED_IN", mark: null },
    ]);
  });

  it("has messages to me or by my mentor, and answers to my questions", async () => {
    await say("COURSE", room.mentor, "To the group", 1, room.course.id);
    await say("COURSE", room.classmate, "Chatter", 1, room.course.id);
    await say("DIRECT", room.classmate, "Just for you", 2);
    await say("DIRECT", room.classmate, "Long ago", 20);
    const ask = (user: TestUser) =>
      db.doubt.create({
        data: { title: "Why?", userId: user.id, courseId: room.course.id },
      });
    const [mine, theirs] = [await ask(room.student), await ask(room.classmate)];
    const answer = (doubt: { id: string }, by: TestUser, days: number) =>
      db.response.create({
        data: {
          doubtId: doubt.id,
          userId: by.id,
          description: `By ${by.name}`,
          createdAt: ago(days * DAY),
        },
      });
    await answer(mine, room.classmate, 4);
    await answer(mine, room.mentor, 3);
    await answer(mine, room.student, 0);
    await answer(theirs, room.mentor, 0);

    const items = await latelyOf(room.student);
    expect(
      items.map((item) => ("text" in item ? item.text : item.kind)),
    ).toEqual(["To the group", "Just for you", `By ${room.mentor.name}`]);
    expect(items[2]).toMatchObject({ kind: "ANSWERED", questionId: mine.id });
  });

  it("stops at five things and at two weeks", async () => {
    for (let days = 1; days <= 20; days += 1)
      await add(days, `session-${days}`);
    const items = await latelyOf(room.student);
    expect(items).toHaveLength(5);
    await db.class.updateMany({
      where: { courseId: room.course.id },
      data: { createdAt: ago(15 * DAY) },
    });
    expect(await latelyOf(room.student)).toEqual([]);
  });
});

it("shows the active days of this week without any feature", async () => {
  await attend(room.student, await add(2, "Monday"));
  await attend(room.student, await add(3, "Sunday before"));
  await handIn(await give(await add(30, "Old"), "Work", 30), 0);
  await attend(room.classmate, await add(1, "Tuesday"));
  const { home } = await as(room.student);
  expect(await home.week()).toEqual([
    { day: "2026-12-14", isActive: true },
    { day: "2026-12-15", isActive: false },
    { day: "2026-12-16", isActive: true },
    { day: "2026-12-17", isActive: false },
    { day: "2026-12-18", isActive: false },
    { day: "2026-12-19", isActive: false },
    { day: "2026-12-20", isActive: false },
  ]);
});
