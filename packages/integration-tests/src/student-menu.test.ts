import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import {
  createAssignment,
  createClassroom,
  createOrganization,
  createSubmission,
} from "./harness/factories";
import { as } from "./harness/session";

const DAY = 24 * 60 * 60 * 1000;
const tomorrow = () => new Date(Date.now() + DAY);

let room: Classroom;
let student: Api;

beforeEach(async () => {
  // Holidays for all colleges, left behind by other tests.
  await db.holidays.deleteMany({ where: { organizationId: null } });
  room = await createClassroom();
  student = await as(room.student);
});

const planned = async () => (await student.menu.student()).planned;

it("counts the assignments a student still has to hand in", async () => {
  await createAssignment(room.cls);
  await createSubmission(room.classmateEnrollment, room.assignment);
  expect((await student.menu.student()).openWork).toBe(2);
  await createSubmission(room.enrollment, room.assignment);
  expect((await student.menu.student()).openWork).toBe(1);
});

it("knows whether there is a course at all", async () => {
  expect((await student.menu.student()).hasCourse).toBe(true);
  const outsider = await as(room.outsider);
  expect(await outsider.menu.student()).toMatchObject({
    hasCourse: false,
    openWork: 0,
  });
});

it("counts work that is linked to the course only through its class", async () => {
  await createAssignment(room.cls, { courseId: null });
  expect((await student.menu.student()).openWork).toBe(2);
});

it("has nothing planned with recordings and undated work", async () => {
  expect(await planned()).toBe(false);
});

it("plans a live class", async () => {
  await db.class.update({
    where: { id: room.cls.id },
    data: { classType: "LIVE", startTime: new Date(), endTime: tomorrow() },
  });
  expect(await planned()).toBe(true);
});

it("plans a due date", async () => {
  await createAssignment(room.cls, { dueDate: tomorrow() });
  expect(await planned()).toBe(true);
});

it("plans a holiday of the own college only", async () => {
  const add = (organizationId: string) =>
    db.holidays.create({
      data: {
        reason: "Festival",
        startDate: new Date(),
        endDate: tomorrow(),
        organizationId,
      },
    });
  await add((await createOrganization()).id);
  expect(await planned()).toBe(false);
  await add(room.organization.id);
  expect(await planned()).toBe(true);
});

describe("whether code is of use to a student", () => {
  const codes = async () => (await student.menu.student()).usesCode;
  beforeEach(() =>
    db.course.update({
      where: { id: room.course.id },
      data: { title: "Spoken English" },
    }),
  );

  it("depends on the course", async () => {
    expect(await codes()).toBe(false);
    await db.course.update({
      where: { id: room.course.id },
      data: { title: "Web development" },
    });
    expect(await codes()).toBe(true);
  });

  it("follows the assignments when the title says nothing", async () => {
    await createAssignment(room.cls, { submissionMode: "SANDBOX" });
    expect(await codes()).toBe(true);
  });

  it("stays for somebody with a playground or a coding profile", async () => {
    const { id: userId } = room.student;
    await db.playgroundDraft.create({
      data: { userId, key: "free:react", files: {} },
    });
    expect(await codes()).toBe(true);
    await db.playgroundDraft.deleteMany({ where: { userId } });
    const professionalProfiles = { leetcode: "somebody" };
    await db.profile.upsert({
      where: { userId },
      create: { userId, professionalProfiles },
      update: { professionalProfiles },
    });
    expect(await codes()).toBe(true);
  });
});

it("has the marks that staff chose, of courses the student can see", async () => {
  const image = "/figures/subjects/music.svg";
  const choose = (data: { image: string | null; isPublished?: boolean }) =>
    db.course.update({ where: { id: room.course.id }, data });
  const marks = () => student.menu.marks();

  // Older courses hold the address of any picture.
  await choose({ image: "https://example.test/a.png" });
  expect(await marks()).toEqual([]);
  await choose({ image });
  expect(await marks()).toEqual([{ title: room.course.title, image }]);
  expect(await (await as(room.outsider)).menu.marks()).toEqual([]);
  await choose({ image, isPublished: false });
  expect(await marks()).toEqual([]);
});
