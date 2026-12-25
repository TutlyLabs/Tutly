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

  it("lists who was not there, the longest absence first", async () => {
    const [early, gone] = await Promise.all([
      createUser(room.organization),
      createUser(room.organization),
    ]);
    for (const user of [early, gone])
      await enroll(user, room.course, room.mentor);
    await db.enrolledUsers.updateMany({
      where: { courseId: room.course.id },
      data: { startDate: daysAgo(100) },
    });
    const before = await createClass(room.course, { createdAt: daysAgo(20) });
    await save(
      [
        [room.student, 60],
        [room.classmate, 60],
      ],
      [],
      before.id,
    );
    await save([
      [early, 10],
      [room.classmate, 50],
    ]);
    await instructor.attendances.setAttended({
      classId,
      username: room.classmate.username,
      attended: false,
    });

    const away = await instructor.attendances.listClassAttendance({
      classId,
      filter: "away",
      sort: "missed",
    });
    expect(
      away.items.map(({ username, missedInARow }) => [username, missedInARow]),
    ).toEqual([
      [gone.username, 2],
      ...[room.student, room.classmate]
        .map(({ username }) => [username, 1] as const)
        .sort(([a], [b]) => a.localeCompare(b)),
    ]);
    const second = await instructor.attendances.listClassAttendance({
      classId,
      filter: "away",
      sort: "missed",
      page: 2,
      limit: 1,
    });
    expect(second.items).toEqual([away.items[1]]);
    expect(away.total).toBe(3);
  });

  it("does not count minutes after staff said that someone was away", async () => {
    await save([
      [room.student, 50],
      [room.classmate, 60],
    ]);
    const said = (attended: boolean | null) =>
      instructor.attendances.setAttended({
        classId,
        username: room.student.username,
        attended,
      });
    const lastOf = async () => {
      const { items } = await instructor.attendances.listClassAttendance({
        classId,
        search: room.student.username,
      });
      return items[0]?.last;
    };
    await said(false);
    expect(await headOf(room.instructor)).toMatchObject({
      present: 1,
      early: 0,
      canSendTo: 1,
    });
    expect(await lastOf()).toEqual(["AWAY"]);
    const { courses } = await instructor.attendances.overview();
    expect(courses[0]?.classes[0]).toMatchObject({ present: 1, early: 0 });

    await said(null);
    expect(await lastOf()).toEqual(["THERE"]);
  });

  it("leaves out students who left the course, in every number", async () => {
    await save([
      [room.student, 60],
      [room.classmate, 60],
    ]);
    await db.enrolledUsers.delete({
      where: { id: room.classmateEnrollment.id },
    });
    const { items, total } = await instructor.attendances.listClassAttendance({
      classId,
    });
    expect(items.map(({ username }) => username)).toEqual([
      room.student.username,
    ]);
    expect(total).toBe(1);
    expect(await headOf(room.instructor)).toMatchObject({
      students: 1,
      present: 1,
    });
    expect(
      await instructor.attendances.getClassAttendanceSummary({ classId }),
    ).toMatchObject({ total: 1, enrolled: 1, recorded: 1, present: 1 });
    const { courses } = await instructor.attendances.overview();
    expect(courses[0]).toMatchObject({
      students: 1,
      classes: [{ isTaken: true, recorded: 1, present: 1 }],
    });

    await db.enrolledUsers.delete({ where: { id: room.enrollment.id } });
    const [course] = (await instructor.attendances.overview()).courses;
    expect(course?.classes).toMatchObject([{ isTaken: true, recorded: 0 }]);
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

  it("is not stopped by the notice that an upload sends", async () => {
    await save([[room.student, 60]]);
    await db.notification.createMany({
      data: [
        { objectIds: [classId], courseId: room.course.id },
        { classId, courseId: room.course.id },
      ].map((causedObjects) => ({
        intendedForId: room.classmate.id,
        causedById: room.instructor.id,
        eventType: "ATTENDANCE_MISSED" as const,
        mediumSent: "NOTIFICATION" as const,
        message: "Class missed",
        causedObjects,
      })),
    });
    expect(await headOf(room.instructor)).toMatchObject({
      canSendTo: 1,
      recordingSentAt: null,
    });
    expect(await send(room.instructor)).toMatchObject({ sent: 1 });
    expect(await send(room.instructor)).toMatchObject({ sent: 0 });
    expect(await noticesOf(room.classmate)).toHaveLength(3);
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
