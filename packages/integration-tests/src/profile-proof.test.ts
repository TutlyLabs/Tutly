import { beforeAll, describe, expect, it } from "vitest";

import { readSkills } from "@tutly/api/jobs/read-skills";
import { db } from "@tutly/db";
import { writeSandpackTemplate, writeSubmission } from "@tutly/storage";
import { addDays, dayKeyOf } from "@tutly/utils/engagement";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import {
  createAssignment,
  createClassroom,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let classmate: Api;

beforeAll(async () => {
  room = await createClassroom();
  classmate = await as(room.classmate);
});

async function newStudent() {
  const user = await createUser(room.organization);
  const enrollment = await enroll(user, room.course, room.mentor);
  return { user, enrollment, api: await as(user) };
}
type Student = Awaited<ReturnType<typeof newStudent>>;

const proofFor = async (viewer: Api, { user }: Student) => {
  const page = await viewer.users.getPublicProfile({ username: user.username });
  if ("isPrivate" in page || !page.proof) throw new Error("expected proof");
  return page.proof;
};

const code = (name: string) =>
  Array.from({ length: 6 }, (_, n) => `${name}(${n});`).join("\n");

async function handInCode(
  { enrollment }: Student,
  files: Record<string, string>,
  marks: Parameters<typeof createSubmission>[2] = { OTHER: 5 },
) {
  const task = await createAssignment(room.cls, { submissionMode: "SANDBOX" });
  const locator = {
    orgId: room.organization.id,
    courseId: room.course.id,
    assignmentId: task.id,
  };
  await writeSandpackTemplate(locator, {
    template: "react",
    files: { "/App.js": code("starter"), "/styles.css": code("given") },
  });
  const work = await createSubmission(enrollment, task, marks);
  await writeSubmission(locator, work.id, files);
  return work;
}

const read = ({ user }: Student) =>
  readSkills.run(
    { username: user.username },
    {
      db,
      jobId: "test",
      attempt: 1,
      reportProgress: () => Promise.resolve(),
    },
  );

describe("skills", () => {
  it("count scored work by what the student wrote in it", async () => {
    const student = await newStudent();
    const app = `import React from "react";\n${code("mine")}`;
    await handInCode(student, {
      "/App.js": app,
      "/styles.css": code("given"),
    });
    await handInCode(student, { "/App.js": app, "/styles.css": code("own") });
    await handInCode(student, { "/main.py": code("print") }, {});
    expect((await proofFor(classmate, student)).skills).toEqual([]);

    expect(await read(student)).toEqual({ found: 3, read: 3 });
    expect((await proofFor(classmate, student)).skills).toEqual([
      { name: "JavaScript", count: 2, lastAt: expect.any(Date) },
      { name: "React", count: 2, lastAt: expect.any(Date) },
      { name: "CSS", count: 1, lastAt: expect.any(Date) },
    ]);
    expect(await read(student)).toEqual({ found: 0, read: 0 });

    await student.api.profile.setHiddenSections({ sections: ["skills"] });
    expect((await proofFor(classmate, student)).skills).toEqual([]);
  });

  it("are read by themselves when the owner opens the page", async () => {
    const student = await newStudent();
    await handInCode(student, { "/main.py": code("print") });
    expect((await proofFor(classmate, student)).unread).toBe(0);
    expect((await proofFor(student.api, student)).unread).toBe(1);
    await expect
      // It takes its turn behind the work that other files have started.
      .poll(async () => (await proofFor(student.api, student)).skills, {
        timeout: 15_000,
      })
      .toMatchObject([{ name: "Python", count: 1 }]);
    expect((await proofFor(student.api, student)).unread).toBe(0);
  });
});

describe("the numbers", () => {
  it("say how much a person has reviewed, from three on", async () => {
    const student = await newStudent();
    const add = async (source: string | null) => {
      const task = await createAssignment(room.cls);
      const work = await createSubmission(student.enrollment, task);
      await db.point.create({
        data: { submissionId: work.id, category: "OTHER", score: 5, source },
      });
    };
    await add(null);
    await add("manual_override");
    await add("runner-orchestrator");
    expect((await proofFor(classmate, student)).reviewed).toBeNull();
    await add(null);
    expect((await proofFor(classmate, student)).reviewed).toBe(3);
    await student.api.profile.setHiddenSections({ sections: ["projects"] });
    expect((await proofFor(classmate, student)).reviewed).toBeNull();
  });

  it("show others a year of learning from 60 days on", async () => {
    const student = await newStudent();
    const today = dayKeyOf(new Date());
    const study = (from: number, to: number) =>
      db.studyDay.createMany({
        data: Array.from({ length: to - from }, (_, n) => ({
          userId: student.user.id,
          day: addDays(today, -(from + n)),
          writtenSec: 3600,
        })),
      });
    await study(0, 59);
    expect((await proofFor(classmate, student)).year).toBeNull();
    expect((await proofFor(student.api, student)).year).toMatchObject({
      activeDays: 59,
      isStrong: false,
    });

    await study(59, 61);
    await study(400, 402);
    const { year } = await proofFor(classmate, student);
    expect(year).toMatchObject({
      from: addDays(today, -364),
      activeDays: 61,
      isStrong: true,
    });
    expect(year?.days[0]).toEqual({ day: addDays(today, -60), amount: 1 });

    await student.api.profile.setHiddenSections({ sections: ["activity"] });
    expect((await proofFor(classmate, student)).year).toBeNull();
  });
});
