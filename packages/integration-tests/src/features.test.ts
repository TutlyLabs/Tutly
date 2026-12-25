import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import { createClassroom, createCourse, createUser } from "./harness/factories";
import { useFeatureSwitches } from "./harness/feature-switches";
import { as } from "./harness/session";

const feature = "engagement.league";

let room: Classroom;
let elsewhere: Classroom;
let student: Api;
let instructor: Api;
let superAdmin: Api;

useFeatureSwitches("alone");

beforeAll(async () => {
  await db.featureFlag.deleteMany({ where: { key: feature } });
  [room, elsewhere] = await Promise.all([createClassroom(), createClassroom()]);
  [student, instructor, superAdmin] = await Promise.all([
    as(room.student),
    as(room.instructor),
    as(await createUser(null, { role: "SUPER_ADMIN" })),
  ]);
});

const isOn = async (api: Api, courseId: string) =>
  (await api.features.mine()).some(
    (course) =>
      course.courseId === courseId && course.features.includes(feature),
  );

describe("switching a feature on", () => {
  it("works per course once the feature is released", async () => {
    const { id: courseId } = room.course;
    const set = (api: Api, on: boolean) =>
      api.features.set({ feature, courseId, on });

    await expectDenied(set(instructor, true));
    await expectDenied(instructor.features.release({ feature, enabled: true }));
    await superAdmin.features.release({ feature, enabled: true });
    expect(await isOn(student, courseId)).toBe(false);

    await expectDenied(set(student, true));
    await expectDenied(set(await as(elsewhere.instructor), true));
    await set(instructor, true);
    expect(await isOn(student, courseId)).toBe(true);
    expect(await isOn(await as(elsewhere.student), elsewhere.course.id)).toBe(
      false,
    );

    await set(instructor, false);
    expect(await isOn(student, courseId)).toBe(false);
  });

  it("works for a whole organisation, and stops everywhere at once", async () => {
    const admin = await as(
      await createUser(room.organization, { role: "ADMIN" }),
    );
    await superAdmin.features.release({ feature, enabled: true });
    await admin.features.set({ feature, on: true });
    expect(await isOn(student, room.course.id)).toBe(true);
    expect(await isOn(await as(elsewhere.student), elsewhere.course.id)).toBe(
      false,
    );

    await superAdmin.features.release({ feature, enabled: false });
    expect(await isOn(student, room.course.id)).toBe(false);
  });

  it("keeps every course when several are switched at once", async () => {
    await superAdmin.features.release({ feature, enabled: true });
    const courses = await Promise.all(
      Array.from({ length: 6 }, () => createCourse(room.instructor)),
    );
    const ids = courses.map((course) => course.id);
    await Promise.all(
      [...ids, ids[0]!].map((courseId) =>
        instructor.features.set({ feature, courseId, on: true }),
      ),
    );
    const { courseIds } = await db.featureFlag.findUniqueOrThrow({
      where: { key: feature },
    });
    expect([...courseIds].sort()).toEqual([...ids].sort());
  });
});
