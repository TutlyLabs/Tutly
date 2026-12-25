import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import {
  createClass,
  createClassroom,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

const DAY = 24 * 60 * 60_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

let room: Classroom;
let instructor: Api;
let classId: string;

beforeEach(async () => {
  room = await createClassroom();
  classId = room.cls.id;
  instructor = await as(room.instructor);
  await db.class.update({
    where: { id: classId },
    data: { createdAt: daysAgo(10), title: "session-2" },
  });
  await db.enrolledUsers.updateMany({
    where: { courseId: room.course.id },
    data: { startDate: daysAgo(100) },
  });
});

const joins = (name: string, minutes: number) => [
  { name, minutes, from: null, to: null },
];
const save = (
  people: [TestUser, number][],
  open: string[] = [],
  id = classId,
) =>
  instructor.attendances.saveReport({
    classId: id,
    presentFrom: 40,
    people: people.map(([user, minutes]) => ({
      username: user.username,
      joins: joins(user.name, minutes),
    })),
    open: open.map((name) => ({ name, joins: joins(name, 50) })),
  });
const headOf = async (user: TestUser) =>
  (await as(user)).attendances.classHead({ classId });

describe("one class", () => {
  it("says who added the report, and what came out", async () => {
    await createClass(room.course, { createdAt: daysAgo(20) });
    expect(await headOf(room.instructor)).toMatchObject({
      title: "session-2",
      number: 2,
      course: { id: room.course.id, title: room.course.title },
      students: 2,
      isTaken: false,
      report: null,
      hasRecording: true,
      canSendTo: 0,
      recordingSentAt: null,
    });

    await save(
      [
        [room.student, 60],
        [room.classmate, 10],
      ],
      ["iPhone"],
    );
    expect(await headOf(room.instructor)).toMatchObject({
      isTaken: true,
      present: 1,
      early: 1,
      report: {
        by: {
          username: room.instructor.username,
          name: room.instructor.name,
        },
        presentFrom: 40,
        openNames: 1,
      },
    });
    expect(await headOf(room.mentor)).toMatchObject({
      students: 1,
      present: 1,
      early: 0,
    });
  });

  it("shows how each student did up to this class", async () => {
    const before = await createClass(room.course, { createdAt: daysAgo(20) });
    const after = await createClass(room.course, { createdAt: daysAgo(5) });
    await save([[room.student, 60]], [], before.id);
    await save([[room.student, 10]]);
    await save([[room.classmate, 60]], [], after.id);

    const { items } = await instructor.attendances.listClassAttendance({
      classId,
    });
    const of = ({ username }: TestUser) =>
      items.find((item) => item.username === username);
    expect(of(room.student)).toMatchObject({
      last: ["THERE", "EARLY"],
      missedInARow: 0,
    });
    expect(of(room.classmate)).toMatchObject({
      last: ["AWAY", "AWAY"],
      missedInARow: 2,
    });
  });

  it("is closed to students and to other colleges", async () => {
    const other = await createClassroom();
    for (const user of [room.student, other.instructor, other.mentor]) {
      const { attendances } = await as(user);
      await expectDenied(attendances.classHead({ classId }));
      await expectDenied(attendances.sendRecording({ classId }));
    }
  });
});

describe("sending the recording", () => {
  const send = async (user: TestUser) =>
    (await as(user)).attendances.sendRecording({ classId });
  const noticesOf = ({ id }: TestUser) =>
    db.notification.findMany({ where: { intendedForId: id } });

  it("tells those who were not there, once", async () => {
    const early = await createUser(room.organization);
    await enroll(early, room.course, room.mentor);
    await save([
      [room.student, 60],
      [early, 10],
    ]);
    expect((await headOf(room.instructor)).canSendTo).toBe(1);

    const first = await send(room.instructor);
    expect(first.sent).toBe(1);
    expect(await noticesOf(room.classmate)).toMatchObject([
      {
        eventType: "ATTENDANCE_MISSED",
        causedById: room.instructor.id,
        customLink: `/courses/class?id=${room.course.id}&classId=${classId}`,
      },
    ]);
    expect(await noticesOf(room.student)).toEqual([]);
    expect(await noticesOf(early)).toEqual([]);

    expect(await send(room.instructor)).toEqual({
      sent: 0,
      sentAt: first.sentAt,
    });
    expect(await noticesOf(room.classmate)).toHaveLength(1);
    expect(await headOf(room.instructor)).toMatchObject({
      canSendTo: 0,
      recordingSentAt: first.sentAt,
    });
  });

  it("goes to the own students when a mentor sends it", async () => {
    const early = await createUser(room.organization);
    await enroll(early, room.course, room.mentor);
    await save([[early, 60]]);
    expect(await send(room.mentor)).toMatchObject({ sent: 1 });
    expect(await noticesOf(room.student)).toHaveLength(1);
    expect(await noticesOf(room.classmate)).toEqual([]);
    expect(await send(room.instructor)).toMatchObject({ sent: 1 });
    expect(await noticesOf(room.student)).toHaveLength(1);
  });

  it("waits for the report and for the recording", async () => {
    await expectError(send(room.instructor), "CONFLICT");
    await save([[room.student, 60]]);
    await db.video.update({
      where: { id: room.cls.videoId },
      data: { videoLink: null },
    });
    await expectError(send(room.instructor), "CONFLICT");
    expect(await noticesOf(room.classmate)).toEqual([]);
  });
});
