import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import {
  addClass,
  addLive,
  ago,
  attend,
  createRoom,
  DAY,
  DRIVE,
  inFuture,
  joined,
  MINUTE,
  NOW,
} from "./harness/course";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createOrganization,
  createSubmission,
  createUser,
} from "./harness/factories";
import { as } from "./harness/session";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});

const mapOf = async (user: TestUser, course: { id: string }) =>
  (await as(user)).classPage.map({ courseId: course.id });

describe("the course outline", () => {
  it("shows each class with my record and the next one for me", async () => {
    const room = await createRoom();
    const { course, student, classmate } = room;
    const [attended, missed, opened, done, next, last] = await Promise.all(
      [60, 50, 40, 30, 5, 4].map((days) => addClass(course, ago(days * DAY))),
    );
    const upcoming = await addLive(course, inFuture(2 * DAY));
    const folder = await db.folder.create({ data: { title: "Hooks" } });
    await db.class.update({
      where: { id: missed!.id },
      data: { folderId: folder.id },
    });
    await attend(student, attended!);
    await attend(classmate, missed!);
    const api = await as(student);
    await api.classPage.open({ classId: opened!.id });
    await api.classPage.setDone({ classId: done!.id, done: true });

    const map = await mapOf(student, course);
    expect(
      map.classes.map((cls) => [cls.id, cls.number, cls.record, cls.stage]),
    ).toEqual([
      [attended!.id, 1, "ATTENDED", "RECORDING"],
      [missed!.id, 2, "MISSED", "RECORDING"],
      [opened!.id, 3, "OPENED", "RECORDING"],
      [done!.id, 4, "DONE", "RECORDING"],
      [next!.id, 5, "NONE", "RECORDING"],
      [last!.id, 6, "NONE", "RECORDING"],
      [upcoming.id, 7, "NONE", "UPCOMING"],
    ]);
    expect(map.classes[1]?.folder).toEqual({ id: folder.id, title: "Hooks" });
    expect(map.nextClassId).toBe(next!.id);

    const other = await mapOf(classmate, course);
    expect(other.classes.map((cls) => cls.record)).toEqual([
      "MISSED",
      "ATTENDED",
      ...Array.from({ length: 5 }, () => "NONE"),
    ]);

    await api.classPage.open({ classId: last!.id });
    expect((await mapOf(student, course)).nextClassId).toBeNull();
  });

  it("turns a live class into its recording", async () => {
    const { course, student } = await createRoom();
    const live = await addLive(course, ago(10 * MINUTE));
    const stage = async () => (await mapOf(student, course)).classes[0]?.stage;
    expect(await stage()).toBe("LIVE");
    vi.setSystemTime(inFuture(2 * 60 * MINUTE));
    expect(await stage()).toBe("ENDED_WITHOUT_RECORDING");
    await db.video.update({
      where: { id: live.videoId },
      data: { videoLink: DRIVE },
    });
    expect(await stage()).toBe("RECORDING");
  });

  it("puts a class on the day its time shows in India, around midnight", async () => {
    const { course, student } = await createRoom();
    await addLive(course, new Date("2026-12-16T23:50:00+05:30"));
    await addLive(course, new Date("2026-12-17T00:10:00+05:30"));
    const { classes } = await mapOf(student, course);
    const shown = classes.map(({ startsAt }) =>
      startsAt!.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }),
    );
    expect(shown).toEqual(["2026-12-16", "2026-12-17"]);
    expect(classes.map(({ day }) => day)).toEqual(shown);
  });

  it("starts a new student at the first class and others at the newest", async () => {
    const { course, student, classmate } = await createRoom();
    const first = await addClass(course, ago(40 * DAY));
    const newest = await addClass(course, ago(DAY));
    await joined(classmate, ago(DAY));
    expect((await mapOf(student, course)).nextClassId).toBe(newest.id);
    expect((await mapOf(classmate, course)).nextClassId).toBe(first.id);
  });

  it("takes work handed in as a sign that the class was seen", async () => {
    const room = await createRoom();
    const first = await addClass(room.course, ago(40 * DAY));
    const second = await addClass(room.course, ago(30 * DAY));
    await addClass(room.course, ago(DAY));
    await createSubmission(room.enrollment, await createAssignment(first));
    const map = await mapOf(room.student, room.course);
    expect(map.nextClassId).toBe(second.id);
    expect(map.classes[0]?.record).toBe("NONE");
  });
});

describe("marking a class", () => {
  it("keeps the first visit and lets the student undo their word", async () => {
    const { course, student } = await createRoom();
    const { id: classId } = await addClass(course, ago(DAY));
    const api = await as(student);
    const record = async () =>
      (await mapOf(student, course)).classes[0]?.record;

    const { openedAt } = await api.classPage.open({ classId });
    vi.setSystemTime(inFuture(60 * MINUTE));
    expect(await api.classPage.open({ classId })).toEqual({ openedAt });
    expect(await record()).toBe("OPENED");

    await api.classPage.setDone({ classId, done: true });
    expect(await record()).toBe("DONE");
    await api.classPage.setDone({ classId, done: false });
    expect(await record()).toBe("OPENED");
  });

  it("leaves a saved position alone", async () => {
    const { course, student } = await createRoom();
    const { id: classId, videoId } = await addClass(course, ago(DAY));
    const row = { userId: student.id, videoId };
    await db.videoProgress.create({ data: { ...row, positionSec: 90 } });
    const api = await as(student);
    await api.classPage.open({ classId });
    await api.classPage.setDone({ classId, done: true });
    expect(await db.videoProgress.findMany({ where: row })).toMatchObject([
      { positionSec: 90 },
    ]);
  });
});

describe("who may use them", () => {
  let room: Classroom;
  let people: Record<string, TestUser>;

  beforeAll(async () => {
    room = await createClassroom();
    const elsewhere = await createOrganization();
    const { student, classmate, mentor, instructor, outsider } = room;
    people = {
      student,
      classmate,
      mentor,
      instructor,
      outsider,
      idleMentor: await createUser(room.organization, { role: "MENTOR" }),
      foreignStudent: await createUser(elsewhere),
      foreignInstructor: await createUser(elsewhere, { role: "INSTRUCTOR" }),
      foreignAdmin: await createUser(elsewhere, { role: "ADMIN" }),
    };
  });

  const CALLS: Record<string, (api: Api) => Promise<unknown>> = {
    map: (api) => api.classPage.map({ courseId: room.course.id }),
    open: (api) => api.classPage.open({ classId: room.cls.id }),
    setDone: (api) =>
      api.classPage.setDone({ classId: room.cls.id, done: true }),
  };
  const MEMBERS = ["student", "classmate", "mentor", "instructor"];

  it.each(Object.keys(CALLS))("%s is for the course only", async (name) => {
    for (const [who, user] of Object.entries(people)) {
      const request = CALLS[name]!(await as(user));
      if (MEMBERS.includes(who)) await expect(request).resolves.toBeDefined();
      else await expectDenied(request);
    }
  });
});
