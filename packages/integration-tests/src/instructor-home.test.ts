import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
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

const DAY = 24 * 60 * 60_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

let room: Classroom;
let home: Api["home"];

beforeEach(async () => {
  room = await createClassroom();
  home = (await as(room.instructor)).home;
  await db.attachment.delete({ where: { id: room.assignment.id } });
  await db.class.update({
    where: { id: room.cls.id },
    data: { createdAt: daysAgo(60) },
  });
  await db.enrolledUsers.updateMany({
    where: { courseId: room.course.id },
    data: { startDate: daysAgo(100) },
  });
});

const held = (days: number) =>
  createClass(room.course, { createdAt: daysAgo(days) });

const attend = (cls: { id: string }, ...users: TestUser[]) =>
  db.attendance.createMany({
    data: users.map(({ username }) => ({
      username,
      classId: cls.id,
      attended: true,
      attendedDuration: 60,
    })),
  });

const handIn = async (
  enrolment: { id: string },
  assignment: { id: string },
  days: number,
  marks = {},
) => {
  const { id } = await createSubmission(enrolment, assignment, marks);
  await db.submission.update({
    where: { id },
    data: { submissionDate: daysAgo(days) },
  });
};

describe("what each class still needs", () => {
  it("is a recording, attendance or an assignment", async () => {
    const complete = await held(9);
    await attend(complete, room.student);
    await createAssignment(complete);
    const bare = await held(2);
    await db.video.update({
      where: { id: bare.videoId },
      data: { videoLink: null },
    });
    await db.attachment.create({
      data: { title: "Slides", attachmentType: "OTHERS", classId: bare.id },
    });
    await held(-3);

    const { courses, classes } = await home.teaching();
    expect(courses).toEqual([
      { id: room.course.id, title: room.course.title, students: 2 },
    ]);
    expect(classes).toMatchObject([
      {
        id: bare.id,
        number: 3,
        hasRecording: false,
        hasAttendance: false,
        hasAssignment: false,
      },
      {
        id: complete.id,
        number: 2,
        hasRecording: true,
        hasAttendance: true,
        hasAssignment: true,
      },
      { id: room.cls.id, number: 1, hasRecording: true, hasAttendance: false },
    ]);
  });

  it("comes with the number in the title, if the course has them", async () => {
    await db.class.update({
      where: { id: room.cls.id },
      data: { title: "Closures" },
    });
    const next = await held(-3);
    const numbers = async () =>
      (await home.teaching()).classes.map(({ number }) => number);
    expect(await numbers()).toEqual([1]);

    await db.class.update({
      where: { id: next.id },
      data: { title: "session-52" },
    });
    expect(await numbers()).toEqual([null]);
    await createClass(room.course, {
      createdAt: daysAgo(1),
      title: "session-51",
    });
    expect(await numbers()).toEqual([51, null]);
  });

  it("does not take the link to a meeting for a recording", async () => {
    const live = await held(1);
    const link = "https://meet.example.test/abc";
    await db.class.update({
      where: { id: live.id },
      data: { classType: "LIVE", meetingUrl: link, startTime: daysAgo(1) },
    });
    await db.video.update({
      where: { id: live.videoId },
      data: { videoType: "ZOOM", videoLink: link },
    });
    expect((await home.teaching()).classes[0]).toMatchObject({
      id: live.id,
      hasRecording: false,
    });
  });

  it("leaves out courses that have ended and those of others", async () => {
    await createClassroom();
    const ended = await createCourse(room.instructor);
    await db.course.update({
      where: { id: ended.id },
      data: { endDate: daysAgo(1) },
    });
    expect((await home.teaching()).courses.map(({ id }) => id)).toEqual([
      room.course.id,
    ]);
  });
});

describe("the people an instructor should know about", () => {
  it("are mentors where something is open", async () => {
    const task = await createAssignment(room.cls);
    await handIn(room.enrollment, task, 4);
    await handIn(room.enrollment, task, 90);
    await handIn(room.classmateEnrollment, task, 2, { OTHER: 9 });
    expect(await home.people()).toMatchObject({
      mentors: [
        {
          person: { id: room.mentor.id, username: room.mentor.username },
          toMark: 1,
          since: expect.any(Date) as Date,
          older: 1,
          missing: 0,
        },
      ],
      lookAt: [],
    });
  });

  it("are students who stay away, those who have just started first", async () => {
    const [gone, steady] = await Promise.all([
      createUser(room.organization),
      createUser(room.organization),
    ]);
    for (const user of [gone, steady])
      await db.enrolledUsers.update({
        where: { id: (await enroll(user, room.course, room.otherMentor)).id },
        data: { startDate: daysAgo(100) },
      });
    const classes = await Promise.all([50, 40, 30, 20, 10, 5].map(held));
    await attend(room.cls, gone, steady, room.student, room.classmate);
    for (const [i, cls] of classes.entries())
      await attend(cls, steady, ...(i < 3 ? [room.student] : []));
    // Nobody uploaded a report for this one, so it counts for nobody.
    await held(1);

    const { lookAt, mentors } = await home.people();
    expect(
      lookAt.map(({ person, reason, last }) => [person.id, reason, last]),
    ).toEqual([
      [
        room.student.id,
        { kind: "MISSED", inARow: 3 },
        ["THERE", "THERE", "AWAY", "AWAY", "AWAY"],
      ],
      ...[gone, room.classmate]
        .sort((a, b) => a.username.localeCompare(b.username))
        .map(({ id }) => [
          id,
          { kind: "MISSED", inARow: 6 },
          Array.from({ length: 5 }, () => "AWAY"),
        ]),
    ]);
    const missing = Object.fromEntries(
      mentors.map(({ person, missing: count }) => [person.id, count]),
    );
    expect(missing).toEqual({ [room.mentor.id]: 1, [room.otherMentor.id]: 2 });
  });

  it("are students who stopped handing in", async () => {
    const tasks = [];
    for (const days of [50, 40, 30, 20, 2]) {
      const cls = await held(days);
      tasks.push(await createAssignment(cls, { title: `Work ${days}` }));
    }
    const [first, second] = tasks;
    await handIn(room.enrollment, first!, 45, { OTHER: 9 });
    expect((await home.people()).lookAt).toMatchObject([
      {
        person: { id: room.student.id },
        courseId: room.course.id,
        reason: { kind: "STOPPED", lastWork: "Work 50" },
        last: [],
      },
    ]);
    await handIn(room.enrollment, second!, 3, { OTHER: 9 });
    expect((await home.people()).lookAt).toEqual([]);
  });
});

describe("open questions", () => {
  it("are the latest ones without an answer", async () => {
    const ask = (data: object, days: number) =>
      db.doubt.create({
        data: {
          userId: room.student.id,
          courseId: room.course.id,
          createdAt: daysAgo(days),
          ...data,
        },
      });
    const older = await ask({ description: "  Why twice?  " }, 5);
    const newer = await ask({ title: "Why empty?", description: "Log" }, 1);
    const answered = await ask({ title: "Answered" }, 1);
    await db.response.create({
      data: { doubtId: answered.id, userId: room.mentor.id, description: "Ok" },
    });
    expect(await home.questions()).toMatchObject([
      {
        id: newer.id,
        text: "Why empty?",
        person: { id: room.student.id },
        courseId: room.course.id,
      },
      { id: older.id, text: "Why twice?" },
    ]);
  });
});

describe("all questions", () => {
  const ask = async (title: string, days: number, courseId = room.course.id) =>
    (
      await db.doubt.create({
        data: {
          title,
          courseId,
          userId: room.student.id,
          createdAt: daysAgo(days),
        },
      })
    ).id;
  const reply = (doubtId: string, { id: userId }: { id: string }) =>
    db.response.create({ data: { doubtId, userId, description: "Me too" } });
  const texts = (page: { items: { text: string }[] }) =>
    page.items.map(({ text }) => text);

  it("stay with the teacher until somebody who teaches has answered", async () => {
    await ask("Newer", 1);
    const mates = await ask("Only classmates", 2);
    const own = await ask("Own words", 3);
    const done = await ask("Done", 4);
    await ask("Oldest", 5);
    await reply(mates, room.classmate);
    await reply(own, room.student);
    await reply(done, room.classmate);
    await reply(done, room.mentor);

    expect(texts(await home.allQuestions({}))).toEqual([
      "Oldest",
      "Own words",
      "Newer",
    ]);
    const answered = await home.allQuestions({ mates: true });
    expect(answered.items).toMatchObject([
      {
        text: "Only classmates",
        answer: { by: room.classmate.name, text: "Me too" },
      },
    ]);
    expect(texts({ items: await home.questions() })).toEqual([
      "Newer",
      "Only classmates",
      "Own words",
    ]);
    expect(await home.questionCounts()).toEqual([
      { courseId: room.course.id, waiting: 3 },
    ]);
  });

  it("say the class and its number, and come page by page", async () => {
    for (const days of [3, 2, 1]) {
      const id = await ask(`Question ${days}`, days);
      await db.doubt.update({
        where: { id },
        data: { classId: room.cls.id, atSec: 60 },
      });
    }
    const first = await home.allQuestions({ limit: 2 });
    expect(first.items[0]).toMatchObject({
      course: { id: room.course.id },
      class: { id: room.cls.id, number: 1 },
      atSec: 60,
    });
    const second = await home.allQuestions({
      limit: 2,
      cursor: first.nextCursor,
    });
    expect([...texts(first), ...texts(second)]).toEqual([
      "Question 3",
      "Question 2",
      "Question 1",
    ]);
    expect(second.nextCursor).toBeNull();
  });

  it("are for those who run the course", async () => {
    await ask("Here", 1);
    const other = (await as((await createClassroom()).instructor)).home;
    expect(texts(await other.allQuestions({}))).toEqual([]);
    for (const user of [room.student, room.mentor]) {
      await expectDenied((await as(user)).home.allQuestions({}));
    }
  });
});

it("follows the chosen courses, and only those of the viewer", async () => {
  const ask = (title: string, { course, student }: Classroom) =>
    db.doubt.create({
      data: { title, userId: student.id, courseId: course.id },
    });
  const second = await createCourse(room.instructor);
  const elsewhere = await createClassroom();
  await handIn(room.enrollment, await createAssignment(room.cls), 4);
  await ask("First", room);
  await ask("Second", { ...room, course: second });
  await ask("Elsewhere", elsewhere);

  const seen = async (...courses: { id: string }[]) => {
    const input = { courseIds: courses.map(({ id }) => id) };
    const [questions, { mentors }] = await Promise.all([
      home.questions(input),
      home.people(input),
    ]);
    return [questions.map(({ text }) => text), mentors.length];
  };
  expect(await seen(room.course)).toEqual([["First"], 1]);
  expect(await seen(second)).toEqual([["Second"], 0]);
  expect(await seen(elsewhere.course)).toEqual([[], 0]);
});

it("is for those who run courses, and never shows another college", async () => {
  await handIn(room.enrollment, await createAssignment(room.cls), 4);
  await db.doubt.create({
    data: { title: "x", userId: room.student.id, courseId: room.course.id },
  });
  const other = (await as((await createClassroom()).instructor)).home;
  expect((await other.people()).mentors).toEqual([]);
  expect(await other.questions()).toEqual([]);
  for (const user of [room.student, room.mentor]) {
    const api = (await as(user)).home;
    await expectDenied(api.teaching());
    await expectDenied(api.people());
    await expectDenied(api.questions());
  }
});
