import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { sendGroup } from "@tutly/api/lib/notifications/group";
import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { createClassroom, createUser, enroll } from "./harness/factories";
import { as } from "./harness/session";

const DAY = 24 * 60 * 60_000;
/** Messages are held back for two minutes, in case more follow. */
const soon = () => new Date(Date.now() + 5 * 60_000);

let owner: Api;
let room: Classroom;
let instructor: Api;
let away: TestUser;
let title: string;

const allow = async (enabled: boolean) => {
  await owner.notificationSettings.setAudience({
    everyone: enabled,
    testUsernames: [],
  });
  await owner.notificationSettings.setSending({
    event: "ATTENDANCE_MISSED",
    enabled,
  });
};

beforeAll(async () => {
  owner = await as(await createUser(null, { role: "SUPER_ADMIN" }));
});

beforeEach(async () => {
  await allow(true);
  room = await createClassroom();
  instructor = await as(room.instructor);
  away = await createUser(room.organization);
  await enroll(away, room.course, room.mentor);
  await db.enrolledUsers.updateMany({
    where: { courseId: room.course.id },
    data: { startDate: new Date(Date.now() - 100 * DAY) },
  });
  title = `Class missed: ${room.cls.title} in ${room.course.title}`;
});

// Files in one worker share a database.
afterAll(() => allow(false));

const joins = (name: string, minutes: number) => [
  { name, minutes, from: null, to: null },
];
const save = (
  people: [TestUser, number][],
  open: string[] = [],
  ifUploaded: "REFUSE" | "REPLACE" = "REFUSE",
) =>
  instructor.attendances.saveReport({
    classId: room.cls.id,
    presentFrom: 40,
    ifUploaded,
    people: people.map(([user, minutes]) => ({
      username: user.username,
      joins: joins(user.name, minutes),
    })),
    open: open.map((name) => ({ name, joins: joins(name, 50) })),
  });

const waiting = () =>
  db.events.count({ where: { announceToCourseId: room.course.id } });

/** Recording happens after the action has returned. */
const send = async () => {
  await vi.waitFor(async () => expect(await waiting()).toBe(1), {
    timeout: 10_000,
  });
  await sendGroup(db, "ATTENDANCE_MISSED", room.course.id, soon());
};

const inbox = async (user: TestUser) =>
  (await (await as(user)).notifications.getNotifications()).map(
    ({ message }) => message,
  );

describe("the notice about a missed class", () => {
  it("reaches who was away, not who was there or left early", async () => {
    await save([
      [room.student, 60],
      [room.classmate, 10],
    ]);
    await send();

    expect(await inbox(away)).toEqual([title]);
    for (const other of [room.student, room.classmate, room.mentor]) {
      expect(await inbox(other)).toEqual([]);
    }
  });

  it("is sent once per student, also when the report is uploaded again", async () => {
    await save([
      [room.student, 60],
      [room.classmate, 60],
    ]);
    await send();
    await save([[room.classmate, 60]], [], "REPLACE");
    await send();
    await save([[room.classmate, 60]], [], "REPLACE");
    await send();

    expect(await inbox(away)).toEqual([title]);
    expect(await inbox(room.student)).toEqual([title]);
    expect(await inbox(room.classmate)).toEqual([]);
  });

  it("reaches someone staff mark as away afterwards", async () => {
    await save([
      [room.student, 60],
      [room.classmate, 60],
    ]);
    await send();
    await instructor.attendances.setAttended({
      classId: room.cls.id,
      username: room.student.username,
      attended: false,
    });
    await send();

    expect(await inbox(room.student)).toEqual([title]);
    expect(await inbox(away)).toEqual([title]);
  });

  it("waits until every name in the report is placed", async () => {
    await save(
      [
        [room.student, 60],
        [room.classmate, 60],
      ],
      ["Somebody"],
    );
    await send();
    expect(await waiting()).toBe(1);
    expect(await inbox(away)).toEqual([]);

    await instructor.attendances.placeName({
      courseId: room.course.id,
      name: "Somebody",
      username: away.username,
    });
    await send();
    expect(await inbox(away)).toEqual([]);
    expect(await waiting()).toBe(0);
  });

  it("does not take a recording that staff sent for the notice", async () => {
    await save([
      [room.student, 60],
      [room.classmate, 60],
    ]);
    const classId = room.cls.id;
    expect(await instructor.attendances.sendRecording({ classId })).toEqual(
      expect.objectContaining({ sent: 1 }),
    );
    await send();
    const recording = `${room.instructor.name} sent you the recording of ${room.cls.title}`;
    expect((await inbox(away)).sort()).toEqual([title, recording].sort());

    // And the other way round: the notice is no recording.
    await save([[room.classmate, 60]], [], "REPLACE");
    await send();
    expect(await instructor.attendances.sendRecording({ classId })).toEqual(
      expect.objectContaining({ sent: 1 }),
    );
    expect((await inbox(room.student)).sort()).toEqual(
      [title, recording].sort(),
    );
    expect(await inbox(away)).toHaveLength(2);
  });

  it("stays quiet about old classes and those before someone joined", async () => {
    const heldAt = (createdAt: Date) =>
      db.class.update({ where: { id: room.cls.id }, data: { createdAt } });
    await heldAt(new Date(Date.now() - 8 * DAY));
    await save([[room.student, 60]]);
    await send();
    expect(await inbox(away)).toEqual([]);

    await heldAt(new Date(Date.now() - 3 * DAY));
    await db.enrolledUsers.updateMany({
      where: { username: away.username },
      data: { startDate: new Date(Date.now() - DAY) },
    });
    await save([[room.student, 60]], [], "REPLACE");
    await send();
    expect(await inbox(away)).toEqual([]);
    expect(await inbox(room.classmate)).toEqual([title]);
  });

  it("is off until staff turn it on", async () => {
    await owner.notificationSettings.setSending({
      event: "ATTENDANCE_MISSED",
      enabled: false,
    });
    await save([[room.student, 60]]);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await waiting()).toBe(0);
  });
});
