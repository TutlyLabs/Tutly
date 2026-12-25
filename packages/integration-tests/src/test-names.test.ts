import { beforeEach, describe, expect, it } from "vitest";

import { readMissingTestNames } from "@tutly/api/jobs/read-test-names";
import { db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClass,
  createClassroom,
} from "./harness/factories";
import { as } from "./harness/session";

const testFile = (group: string, test: string) =>
  `describe("${group}", () => {\n  it("${test}", () => {});\n});`;

const template = {
  template: "react",
  files: {
    "/App.js": "starter",
    "/App.test.js": testFile("Assignment: Fetch users", "Task 1: Fetch data"),
    "/__hidden__/extra.test.js": testFile("Secret topic", "secret test"),
    "/marked.test.js": {
      code: testFile("Secret topic", "secret test"),
      hidden: true,
    },
  },
};
const names = { topics: ["Fetch users"], tests: ["Task 1: Fetch data"] };

let room: Classroom;
let instructor: Api;
let assignmentId: string;

beforeEach(async () => {
  room = await createClassroom();
  instructor = await as(room.instructor);
  await db.class.update({
    where: { id: room.cls.id },
    data: { title: "session-52" },
  });
  const assignment = await createAssignment(room.cls, {
    submissionMode: "SANDBOX",
  });
  assignmentId = assignment.id;
  await instructor.attachments.updateAttachmentSandboxTemplate({
    id: assignmentId,
    sandboxTemplate: template,
  });
});

const stored = () =>
  db.attachment.findUniqueOrThrow({
    where: { id: assignmentId },
    select: { testNames: true, updatedAt: true },
  });

describe("the names in the tests of an assignment", () => {
  it("are kept when the template is saved, without the hidden ones", async () => {
    expect((await stored()).testNames).toEqual(names);
  });

  it("are read later for templates saved before", async () => {
    await db.attachment.update({
      where: { id: assignmentId },
      data: { testNames: Prisma.DbNull },
    });
    const before = await stored();
    const read = () =>
      readMissingTestNames.run(
        {},
        {
          db,
          jobId: "test",
          attempt: 1,
          reportProgress: () => Promise.resolve(),
        },
      );

    await read();
    const after = { testNames: names, updatedAt: before.updatedAt };
    expect(await stored()).toEqual(after);
    await read();
    expect(await stored()).toEqual(after);
  });
});

describe("ideas for the names of classes", () => {
  const ideas = (api: Api) =>
    api.classes.nameIdeas({ courseId: room.course.id });

  it("are given for a class that only has a number", async () => {
    const other = await createClass(room.course);
    await createAssignment(other);
    expect(await ideas(instructor)).toEqual([
      { classId: room.cls.id, title: "Fetch users" },
    ]);

    await instructor.classes.renameClasses({
      courseId: room.course.id,
      names: await ideas(instructor),
    });
    expect(await ideas(instructor)).toEqual([]);
  });

  it("are for those who manage the course", async () => {
    const elsewhere = await createClassroom();
    for (const user of [room.student, room.mentor, elsewhere.instructor])
      await expectDenied(ideas(await as(user)));
  });
});
