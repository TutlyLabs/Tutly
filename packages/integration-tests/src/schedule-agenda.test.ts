import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import {
  createAssignment,
  createClass,
  createClassroom,
  createCourse,
  createSubmission,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
beforeEach(async () => {
  room = await createClassroom();
});

const at = (time: string) => new Date(`2030-03-10T${time}+05:30`);
const day = { from: at("00:00"), to: new Date("2030-03-11T00:00+05:30") };
const read = async (user: TestUser, range = day) =>
  (await as(user)).schedule.between(range);
const titlesOf = async (user: TestUser, range = day) =>
  (await read(user, range)).items.map(({ title }) => title);

const createLive = async (title: string, start: Date, end: Date | null) => {
  const { id } = await createClass(room.course, { title });
  return db.class.update({
    where: { id },
    data: { classType: "LIVE", startTime: start, endTime: end },
  });
};
const createHoliday = (
  reason: string,
  startDate: Date,
  endDate: Date,
  rest: { organizationId?: string | null; courseId?: string } = {},
) =>
  db.holidays.create({
    data: {
      reason,
      startDate,
      endDate,
      organizationId: room.organization.id,
      ...rest,
    },
  });

describe("the days of a schedule", () => {
  it("hold classes, due dates and holidays, the first first", async () => {
    await createAssignment(room.cls, { title: "Due", dueDate: at("23:59") });
    await createLive("Live", at("18:00"), at("19:00"));
    await createHoliday("Holi", at("00:00"), at("00:00"));
    const { items, courses } = await read(room.student);
    expect(items).toMatchObject([
      { kind: "holiday", title: "Holi", canEdit: false },
      {
        ...{ kind: "class", title: "Live", number: 2, recorded: false },
        ...{ start: at("18:00"), end: at("19:00") },
      },
      { kind: "due", title: "Due", status: { kind: "todo", started: false } },
    ]);
    expect(courses).toEqual([{ id: room.course.id, title: room.course.title }]);
  });

  it("leave out what only touches them, and keep what still runs", async () => {
    await createLive("Runs", at("18:00"), at("19:00"));
    await createLive("Has no end", at("18:15"), null);
    await createHoliday("Lasts all day", at("00:00"), at("00:00"));
    const evening = { ...day, from: at("18:30") };
    expect(await titlesOf(room.student, evening)).toEqual([
      "Lasts all day",
      "Runs",
    ]);
    expect(await titlesOf(room.student, { ...day, from: at("19:00") })).toEqual(
      ["Lasts all day"],
    );
    const before = { from: new Date("2030-03-09T00:00+05:30"), to: day.from };
    expect(await titlesOf(room.student, before)).toEqual([]);
  });

  it("date a recorded class by when it was added", async () => {
    await createClass(room.course, { title: "Old", createdAt: at("09:00") });
    expect((await read(room.student)).items).toMatchObject([
      { title: "Old", recorded: true, end: null, start: at("09:00") },
    ]);
  });

  it("know what a student has handed in, and nothing of it for staff", async () => {
    const work = await createAssignment(room.cls, { dueDate: at("20:00") });
    await createSubmission(room.enrollment, work);
    const statusFor = async (user: TestUser) =>
      (await read(user)).items.map((item) => "status" in item && item.status);
    expect(await statusFor(room.student)).toEqual([{ kind: "waiting" }]);
    expect(await statusFor(room.classmate)).toEqual([
      { kind: "todo", started: false },
    ]);
    expect(await statusFor(room.instructor)).toEqual([null]);
  });
});

describe("who sees what", () => {
  it("is only what belongs to the own courses", async () => {
    const elsewhere = await createCourse(room.mentor);
    const cls = await createClass(elsewhere, { createdAt: at("09:00") });
    await createAssignment(cls, { dueDate: at("20:00") });
    await createHoliday("Theirs", at("00:00"), at("00:00"), {
      courseId: elsewhere.id,
    });
    expect(await titlesOf(room.student)).toEqual([]);
    expect(await titlesOf(room.outsider)).toEqual([]);
    expect(await titlesOf(room.mentor)).toHaveLength(3);
  });

  it("leaves out a course that is not published, but not for its teacher", async () => {
    await createLive("Hidden", at("18:00"), at("19:00"));
    await db.course.update({
      where: { id: room.course.id },
      data: { isPublished: false },
    });
    expect(await titlesOf(room.student)).toEqual([]);
    expect(await titlesOf(room.instructor)).toEqual(["Hidden"]);
  });

  it("lets staff change the holidays of their college only", async () => {
    await createHoliday("Ours", at("00:00"), at("00:00"));
    await createHoliday("Everywhere", at("01:00"), at("01:00"), {
      organizationId: null,
    });
    const { items, canAddHoliday } = await read(room.instructor);
    expect(items).toMatchObject([
      { title: "Ours", canEdit: true },
      { title: "Everywhere", canEdit: false },
    ]);
    expect(canAddHoliday).toBe(true);
    expect((await read(room.student)).canAddHoliday).toBe(false);
  });
});

describe("what happened lately", () => {
  it("leaves out a class that still runs", async () => {
    const now = Date.now();
    await createLive("Now", new Date(now - 60_000), new Date(now + 60_000));
    await createLive("Over", new Date(now - 90_000), new Date(now - 30_000));
    const { home } = await as(room.student);
    const all = await home.lately({ courseId: room.course.id, all: true });
    const titles = all.flatMap((item) =>
      item.kind === "CLASS" ? item.class.title : [],
    );
    expect(titles).toContain("Over");
    expect(titles).not.toContain("Now");
  });

  it("gives the schedule more of it than the home page", async () => {
    for (let index = 0; index < 13; index++) await createClass(room.course);
    const { home } = await as(room.student);
    const count = async (all?: boolean) =>
      (await home.lately({ courseId: room.course.id, all })).length;
    expect(await count()).toBe(5);
    expect(await count(true)).toBe(12);
  });

  it("names the newest class as well when all is asked for", async () => {
    const { home } = await as(room.student);
    const kinds = async (all?: boolean) =>
      (await home.lately({ courseId: room.course.id, all })).map(
        ({ kind }) => kind,
      );
    expect(await kinds()).toEqual([]);
    expect(await kinds(true)).toEqual(["CLASS"]);
  });
});
