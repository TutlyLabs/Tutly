import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";
import { ENGAGEMENT_FEATURES } from "@tutly/utils/engagement";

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
  // The league cannot be switched on without it.
  await superAdmin.features.release({
    feature: "engagement.points",
    enabled: true,
  });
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

  it("takes points along, and lets them go with the last that needs them", async () => {
    const course = await createCourse(room.instructor);
    const { id: courseId } = course;
    const all = [
      "engagement.points",
      "engagement.league",
      "engagement.streak",
      "engagement.badges",
    ] as const;
    const set = (feature: (typeof all)[number], on: boolean) =>
      instructor.features.set({ feature, courseId, on });
    const areOn = async () =>
      (await instructor.features.mine()).find(
        (one) => one.courseId === courseId,
      )?.features;
    const switches = async () =>
      (await instructor.features.ofCourse({ courseId })).map(
        ({ feature, isOn }) => `${feature.split(".")[1]} ${isOn}`,
      );
    // Files that ran before may have released any of them.
    await db.featureFlag.deleteMany({
      where: { key: { in: [...ENGAGEMENT_FEATURES] } },
    });
    await superAdmin.features.release({ feature, enabled: true });
    // The league is there, but not the points it needs.
    await expect(set("engagement.league", true)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await switches()).toEqual([]);
    expect(await instructor.features.canSwitch()).toBe(false);
    for (const one of all)
      await superAdmin.features.release({ feature: one, enabled: true });
    expect(await switches()).toEqual([
      "league false",
      "streak false",
      "badges false",
    ]);
    expect(await instructor.features.canSwitch()).toBe(true);
    await expectDenied((await as(room.mentor)).features.canSwitch());

    await set("engagement.league", true);
    await set("engagement.badges", true);
    expect(await areOn()).toEqual([
      "engagement.points",
      "engagement.league",
      "engagement.badges",
    ]);
    await set("engagement.league", false);
    expect(await areOn()).toEqual(["engagement.points", "engagement.badges"]);
    await set("engagement.streak", true);
    await set("engagement.badges", false);
    expect(await areOn()).toEqual(["engagement.streak"]);
    expect(await switches()).toEqual([
      "league false",
      "streak true",
      "badges false",
    ]);

    const outsiders = [student, await as(elsewhere.instructor)];
    for (const other of outsiders)
      await expectDenied(other.features.ofCourse({ courseId }));
  });

  it("works for a whole organisation, and stops everywhere at once", async () => {
    const admin = await as(
      await createUser(room.organization, { role: "ADMIN" }),
    );
    await superAdmin.features.release({ feature, enabled: true });
    expect(await isOn(admin, room.course.id)).toBe(false);
    await admin.features.set({ feature, on: true });
    expect(await isOn(student, room.course.id)).toBe(true);
    // An admin has every course of the college, and no other.
    expect(await isOn(admin, room.course.id)).toBe(true);
    expect(await isOn(admin, elsewhere.course.id)).toBe(false);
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
