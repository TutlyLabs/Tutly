import { beforeEach, expect, it } from "vitest";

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
