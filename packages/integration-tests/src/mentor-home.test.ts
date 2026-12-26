import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import {
  addClass,
  ago,
  attend,
  createRoom,
  DAY,
  joined,
  NOW,
} from "./harness/course";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createCourse,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Awaited<ReturnType<typeof createRoom>>;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  room = await createRoom();
});
afterEach(() => {
  vi.useRealTimers();
});

const homeOf = async (user: TestUser) => (await as(user)).home;
const input = () => ({ courseId: room.course.id });

const held = (days: number, title = `Held ${days}`) =>
  addClass(room.course, ago(days * DAY), { title });

/** Another student of the mentor, in the course for a hundred days. */
async function mentee() {
  const user = await createUser(room.organization);
  const enrolment = await enroll(user, room.course, room.mentor);
  await joined(user, ago(100 * DAY));
  return { user, enrolment };
}

async function handIn(
  enrolment: { id: string },
  work: { id: string },
  days: number,
  points = {},
) {
  const { id } = await createSubmission(enrolment, work, points);
  return db.submission.update({
    where: { id },
    data: { submissionDate: ago(days * DAY) },
  });
}

const run = (
  submission: { id: string; attachmentId: string },
  days: number,
  results: { title: string; passed: boolean; visibility?: string }[],
) => {
  const visible = results.filter(({ visibility }) => visibility !== "HIDDEN");
  return db.submissionTestRun.create({
    data: {
      submissionId: submission.id,
      assignmentId: submission.attachmentId,
      visiblePassed: visible.filter(({ passed }) => passed).length,
      visibleTotal: visible.length,
      outputSummary: { results },
      createdAt: ago(days * DAY),
    },
  });
};

it("lists the running courses with the own group", async () => {
  await mentee();
  const past = await createCourse(room.instructor);
  await db.course.update({
    where: { id: past.id },
    data: { endDate: ago(DAY) },
  });
  await enroll(room.student, past, room.mentor);
  const group = {
    id: room.course.id,
    title: room.course.title,
    students: 2,
    inCourse: 3,
  };
  const { groups } = await homeOf(room.mentor);
  expect(await groups()).toEqual([{ ...group, chatId: null }]);

  const chat = (mentor: TestUser) =>
    db.chatGroup.create({
      data: {
        name: "Group",
        type: "MENTOR",
        courseId: room.course.id,
        mentorUsername: mentor.username,
        createdById: mentor.id,
      },
    });
  await chat(room.otherMentor);
  const { id: chatId } = await chat(room.mentor);
  expect(await groups()).toEqual([{ ...group, chatId }]);
  expect(await (await homeOf(room.instructor)).groups()).toEqual([]);
});

describe("who needs the mentor", () => {
  it("has every reason, the most useful first", async () => {
    const [gone, stuck, early, fine] = [
      await mentee(),
      await mentee(),
      await mentee(),
      await mentee(),
    ];
    const always = [stuck.user, early.user, fine.user, room.classmate];
    const days = [70, 60, 50, 40, 30, 20, 10, 5];
    const tasks = [];
    for (const [i, day] of days.entries()) {
      const cls = await held(day);
      tasks.push(await createAssignment(cls, { title: `Work ${day}` }));
      for (const user of always) {
        if (user === early.user && i >= 6) {
          await db.attendance.create({
            data: {
              username: user.username,
              classId: cls.id,
              attended: false,
              attendedDuration: i === 6 ? 20 : 24,
            },
          });
        } else await attend(user, cls);
      }
      // The student was there until three classes ago.
      if (i < 5) await attend(room.student, cls);
    }
    for (const task of tasks) {
      await handIn(early.enrolment, task, 4, { OTHER: 9 });
      await handIn(fine.enrolment, task, 4, { OTHER: 9 });
    }
    await handIn(room.enrollment, tasks[0]!, 60, { OTHER: 9 });

    const topic = "Assignment: ES6 Modules";
    const last = tasks[tasks.length - 1]!;
    await db.attachment.update({
      where: { id: last.id },
      data: { testNames: { topics: ["ES6 Modules"], tests: [] } },
    });
    const attempt = await handIn(stuck.enrolment, last, 1, { OTHER: 9 });
    const imports = `/app.test.ts > ${topic} > Task 2: Check named imports`;
    const secret = "/__hidden__/x.test.ts > secret > Never tell";
    for (const [i, passed] of [true, false, false, false].entries())
      await run(attempt, 4 - i, [
        { title: imports, passed },
        { title: "Task 1", passed: i > 2 },
        { title: secret, passed: false },
        { title: "Also hidden", passed: false, visibility: "HIDDEN" },
      ]);

    const needs = await (await homeOf(room.mentor)).needs(input());
    expect(needs.counts).toEqual({ all: 4, missed: 2, stopped: 1, stuck: 1 });
    expect(needs.items).toEqual([
      {
        person: {
          id: room.student.id,
          username: room.student.username,
          name: room.student.name,
          image: null,
        },
        reasons: [
          {
            kind: "MISSED",
            inARow: 3,
            attended: 5,
            held: 8,
            lastThere: ago(30 * DAY),
          },
          { kind: "STOPPED", lastWork: "Work 70" },
        ],
        last: ["THERE", "THERE", "AWAY", "AWAY", "AWAY"],
      },
      expect.objectContaining({
        person: expect.objectContaining({ id: stuck.user.id }) as object,
        reasons: [
          {
            kind: "STUCK",
            work: { id: last.id, title: "Work 5", topic: "ES6 Modules" },
            test: "Task 2: Check named imports",
            times: 3,
          },
        ],
      }),
      {
        person: expect.objectContaining({ id: early.user.id }) as object,
        reasons: [{ kind: "LEFT_EARLY", minutes: [20, 24] }],
        last: ["THERE", "THERE", "THERE", "EARLY", "EARLY"],
      },
      expect.objectContaining({
        person: expect.objectContaining({ id: gone.user.id }) as object,
        reasons: [
          { kind: "MISSED", inARow: 8, attended: 0, held: 8, lastThere: null },
          { kind: "NOTHING_HANDED_IN" },
        ],
      }),
    ]);
    expect(JSON.stringify(needs)).not.toMatch(/Never tell|Also hidden/);

    const { lookAt } = await (await homeOf(room.instructor)).people();
    const first = lookAt[0]!;
    expect(first.person.id).toBe(needs.items[0]!.person.id);
    expect(first.reason).toEqual({ kind: "MISSED", inARow: 3 });
  });

  it("does not call one bad run or an old one stuck", async () => {
    const task = await createAssignment(await held(30));
    const attempt = await handIn(room.enrollment, task, 1, { OTHER: 9 });
    const failed = [{ title: "Task 1", passed: false }];
    for (const days of [20, 19, 18, 2, 1]) await run(attempt, days, failed);
    const { items } = await (await homeOf(room.mentor)).needs(input());
    expect(items).toEqual([]);
  });
});

it("shows what waits for a mark, and only counts the old pile", async () => {
  const task = await createAssignment(await held(50), {
    title: "Modules",
    testNames: { topics: ["ES6 Modules"], tests: [] },
  });
  const { enrolment } = await mentee();
  const waiting = await handIn(room.enrollment, task, 2);
  await run(waiting, 2, [
    { title: "a", passed: true },
    { title: "b", passed: false },
  ]);
  const newest = await handIn(enrolment, task, 1);
  await handIn(room.enrollment, task, 60);
  await handIn(room.enrollment, task, 1, { OTHER: 9 });
  await handIn(room.classmateEnrollment, task, 1);

  const { total, older, items } = await (
    await homeOf(room.mentor)
  ).toMark(input());
  expect({ total, older }).toEqual({ total: 2, older: 1 });
  expect(items).toMatchObject([
    { submissionId: newest.id, tests: null },
    {
      submissionId: waiting.id,
      person: { id: room.student.id },
      work: { id: task.id, title: "Modules", topic: "ES6 Modules" },
      submittedAt: ago(2 * DAY),
      tests: { passed: 1, total: 2 },
    },
  ]);
});

describe("how many were there", () => {
  it("compares the group with the course in the last ten classes", async () => {
    for (let n = 1; n <= 12; n += 1) {
      const cls = await held(30 - n, `session-${n}`);
      await attend(room.classmate, cls);
      if (n % 2 === 0) await attend(room.student, cls);
    }
    await held(1, "session-13");
    const { last, classes } = await (
      await homeOf(room.mentor)
    ).present(input());
    expect(classes.map(({ number }) => number)).toEqual([
      3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(classes.slice(-2)).toMatchObject([
      {
        group: { present: 0, students: 1 },
        course: { present: 1, students: 2 },
      },
      {
        group: { present: 1, students: 1 },
        course: { present: 2, students: 2 },
      },
    ]);
    expect(last).toMatchObject({
      id: classes[9]!.id,
      number: 12,
      students: 1,
      present: 1,
      canSendTo: 0,
    });
  });

  it("does not count a class before a student joined", async () => {
    const before = await held(20);
    await attend(room.classmate, before);
    await joined(room.student, ago(10 * DAY));
    const { classes } = await (await homeOf(room.mentor)).present(input());
    expect(classes).toMatchObject([
      {
        group: { present: 0, students: 0 },
        course: { present: 1, students: 1 },
      },
    ]);
  });

  it("is empty before the first report", async () => {
    await held(3);
    expect(await (await homeOf(room.mentor)).present(input())).toEqual({
      last: null,
      classes: [],
    });
  });
});

it("is only for mentors, and only for their own group", async () => {
  const other = await createClassroom();
  await handIn(room.enrollment, await createAssignment(await held(3)), 1);
  const theirs = await homeOf(room.otherMentor);
  expect((await theirs.toMark(input())).total).toBe(0);
  for (const user of [
    room.student,
    room.instructor,
    other.mentor,
    other.instructor,
  ]) {
    const home = await homeOf(user);
    await expectDenied(home.needs(input()));
    await expectDenied(home.toMark(input()));
    await expectDenied(home.present(input()));
  }
});
