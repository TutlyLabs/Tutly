import { beforeAll, describe, expect, it } from "vitest";

import { appRouter } from "@tutly/api";
import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createClassroom,
  createOrganization,
  createSubmission,
  createUser,
  uid,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api;
let admin: Api;
let otherAdmin: Api;

beforeAll(async () => {
  room = await createClassroom();
  await createSubmission(room.enrollment, room.assignment);
  const [runs, elsewhere] = await Promise.all([
    createUser(room.organization, { role: "ADMIN" }),
    createUser(await createOrganization(), { role: "ADMIN" }),
  ]);
  [instructor, admin, otherAdmin] = await Promise.all(
    [room.instructor, runs, elsewhere].map(as),
  );
});

const find = (api: Api, name: string) =>
  name
    .split(".")
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)[key],
      api,
    ) as (input?: unknown) => Promise<unknown>;

const answerTo = (api: Api, name: string) =>
  find(api, name)().then(
    () => "OK",
    (error: { code?: string }) => error.code,
  );

describe("an admin of a college", () => {
  it("is let in wherever an instructor is", async () => {
    const questions = Object.entries(
      appRouter._def.procedures as unknown as Record<
        string,
        { _def: { type: string } }
      >,
    )
      .filter(([, { _def }]) => _def.type === "query")
      .map(([name]) => name);
    expect(questions.length).toBeGreaterThan(100);

    const refused: string[] = [];
    for (const name of questions) {
      if ((await answerTo(instructor, name)) !== "OK") continue;
      const answer = await answerTo(admin, name);
      if (answer !== "OK") refused.push(`${name}: ${answer}`);
    }
    expect(refused).toEqual([]);
  });

  it.each<[string, (api: Api) => Promise<unknown>]>([
    ["the courses", (api) => api.staffCourses.list()],
    ["the home page", (api) => api.home.teaching()],
    ["what waits to be marked", (api) => api.marking.overview()],
    ["the attendance", (api) => api.attendances.overview()],
    ["the search", (api) => api.search.find({ query: room.course.title })],
  ])("finds every course of the college in %s", async (_label, ask) => {
    expect(JSON.stringify(await ask(admin))).toContain(room.course.id);
    expect(JSON.stringify(await ask(otherAdmin))).not.toContain(room.course.id);
  });

  it("runs the course of a colleague like an instructor", async () => {
    const courseId = room.course.id;
    const { username } = await createUser(room.organization);
    const enroll = (api: Api) =>
      api.courses.enrollStudentToCourse({ courseId, username });
    await expectDenied(enroll(otherAdmin));
    await enroll(admin);
    expect(
      await db.enrolledUsers.count({ where: { courseId, username } }),
    ).toBe(1);
    await expectDenied(
      otherAdmin.courses.unenrollStudentFromCourse({ courseId, username }),
    );
    await admin.courses.unenrollStudentFromCourse({ courseId, username });
  });

  it("deletes an empty course of a colleague, but none of another college", async () => {
    const { id } = await db.course.create({
      data: { title: uid(), createdById: room.instructor.id },
    });
    await expectDenied(otherAdmin.courses.deleteCourse({ id }));
    expect(await db.course.count({ where: { id } })).toBe(1);
    await admin.courses.deleteCourse({ id });
    expect(await db.course.count({ where: { id } })).toBe(0);
  });
});
