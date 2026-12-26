import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";

import type { SandpackTemplate } from "@tutly/api/lib/template-policy";
import type { Class } from "@tutly/db";
import { ASSIGNMENT_DRAFT } from "@tutly/api/lib/drafts";
import { locatorFrom, locatorSelect } from "@tutly/api/lib/storage-locator";
import { db } from "@tutly/db";
import { readSandpackTemplate } from "@tutly/storage";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import {
  createAssignment,
  createClass,
  createClassroom,
  createCourse,
  createOrganization,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

const DAY = 24 * 60 * 60_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

const template = {
  template: "react",
  files: {
    "/App.js": "starter",
    "/App.test.js": `it("shows the users", () => {});`,
    "/final.test.js": { code: `it("secret", () => {});`, hidden: true },
  },
};

let room: Classroom;
let instructor: Api;
/** The other batch, taught by the same instructor. */
let batch: { id: string };
let classes: Pick<Class, "id" | "courseId">[];

beforeEach(async () => {
  room = await createClassroom();
  instructor = await as(room.instructor);
  batch = await createCourse(room.instructor);
  await enroll(room.outsider, batch);
  classes = [];
  for (const days of [9, 5]) {
    classes.push(await createClass(batch, { createdAt: daysAgo(days) }));
  }
});

type Input = Parameters<Api["attachments"]["copyAssignments"]>[0];

const copyOf = (
  assignments: Input["into"][number]["assignments"],
  courseId = batch.id,
): Input => ({
  fromCourseId: room.course.id,
  into: [{ courseId, assignments }],
  idempotencyKey: randomUUID(),
});

const inBatch = () =>
  db.attachment.findMany({
    where: { courseId: batch.id },
    orderBy: { createdAt: "asc" },
  });

const templateOf = async (id: string) =>
  readSandpackTemplate(
    locatorFrom(
      await db.attachment.findUniqueOrThrow({
        where: { id },
        select: locatorSelect,
      }),
    ),
  ) as Promise<SandpackTemplate | null>;

describe("copying assignments into another course", () => {
  it("brings text, starter code, tests and settings, but no student work", async () => {
    const source = await createAssignment(room.cls, {
      title: "Fetch users",
      submissionMode: "SANDBOX",
      details: "Load the users",
      detailsJson: { type: "doc", content: [null, "Load the users"] },
      link: "https://example.test/task",
      maxSubmissions: 4,
      dueDate: new Date("2099-01-31T18:29:59Z"),
      gitTemplateRepo: "course/template",
    });
    await instructor.attachments.updateAttachmentSandboxTemplate({
      id: source.id,
      sandboxTemplate: template,
    });
    const archive = await db.assignmentArtifact.create({
      data: {
        assignmentId: source.id,
        kind: "STARTER",
        bucket: "files",
        objectKey: `starter/${source.id}.zip`,
        sizeBytes: 12n,
      },
    });
    await db.assignmentConfig.create({
      data: { assignmentId: source.id, testCommand: "npm test" },
    });
    await db.assignmentTestCase.create({
      data: {
        assignmentId: source.id,
        artifactId: archive.id,
        title: "case",
        command: "npm test",
        visibility: "HIDDEN",
        points: 7,
      },
    });
    const submission = await createSubmission(room.enrollment, source, {
      OTHER: 5,
    });
    await db.submissionTestRun.create({
      data: { assignmentId: source.id, submissionId: submission.id },
    });
    await db.assignmentArtifact.create({
      data: {
        assignmentId: source.id,
        submissionId: submission.id,
        kind: "SUBMISSION",
        bucket: "files",
        objectKey: `work/${submission.id}.zip`,
      },
    });

    const { copies } = await instructor.attachments.copyAssignments(
      copyOf([{ id: source.id, classId: classes[1]!.id }]),
    );
    expect(copies).toEqual([
      {
        id: expect.any(String) as string,
        sourceId: source.id,
        title: "Fetch users",
        courseId: batch.id,
        classId: classes[1]!.id,
        dueDate: source.dueDate,
      },
    ]);
    const { id } = copies[0]!;
    const copy = await db.attachment.findUniqueOrThrow({
      where: { id },
      include: {
        workspaceConfig: true,
        testCases: true,
        artifacts: true,
        submissions: true,
        testRuns: true,
        reviews: true,
      },
    });
    const { title, details, detailsJson, link, maxSubmissions } = source;
    expect(copy).toMatchObject({
      title,
      details,
      detailsJson,
      link,
      maxSubmissions,
      attachmentType: "ASSIGNMENT",
      submissionMode: "SANDBOX",
      gitTemplateRepo: "course/template",
      testNames: { tests: ["shows the users"] },
      workspaceConfig: { testCommand: "npm test" },
      testCases: [{ title: "case", visibility: "HIDDEN", points: 7 }],
      artifacts: [{ kind: "STARTER", objectKey: archive.objectKey }],
      submissions: [],
      testRuns: [],
      reviews: [],
    });
    expect(copy.testCases[0]!.artifactId).toBe(copy.artifacts[0]!.id);
    expect(copy.artifacts[0]!.id).not.toBe(archive.id);
    expect(await templateOf(id)).toEqual(await templateOf(source.id));

    // Hidden stays hidden, and a change to the copy leaves the original alone.
    const student = await as(room.outsider);
    const { assignment } =
      await student.assignments.getAssignmentDetailsForSubmission({ id });
    const seen = Buffer.from(assignment.sandboxTemplate ?? "", "base64");
    expect(seen.toString()).toContain("starter");
    expect(seen.toString()).not.toContain("secret");
    await instructor.attachments.updateAttachmentSandboxTemplate({
      id,
      sandboxTemplate: { template: "react", files: { "/App.js": "changed" } },
    });
    expect((await templateOf(source.id))?.files).toMatchObject(template.files);

    expect(
      await db.submission.count({ where: { attachmentId: source.id } }),
    ).toBe(1);
  });

  it("brings a coding exercise with its solution and tests", async () => {
    const { id } = await instructor.exercises.save({
      courseId: room.course.id,
      title: "Add the numbers",
      exercise: {
        kind: "PROGRAM",
        languages: ["python"],
        solution: { language: "python", code: "print(3)" },
      },
      tests: [{ input: "1 2", expected: "3", isHidden: true, points: 2 }],
    });
    await instructor.attachments.copyAssignments(
      copyOf([{ id, classId: classes[1]!.id }]),
    );
    const [copy] = await inBatch();
    const [original, copied] = await Promise.all(
      [id, copy!.id].map((exerciseId) =>
        instructor.exercises.forEditing({ id: exerciseId }),
      ),
    );
    expect(copied?.exercise).toEqual(original?.exercise);
    expect(copied?.tests).toMatchObject([{ input: "1 2", isHidden: true }]);
  });

  it("goes into several courses at once, in the order of the originals", async () => {
    const third = await createCourse(room.instructor);
    const second = await createAssignment(room.cls, {
      dueDate: daysAgo(30),
    });
    const both = [
      { id: second.id, classId: null },
      { id: room.assignment.id, classId: null },
    ];
    const { copies } = await instructor.attachments.copyAssignments({
      ...copyOf(both),
      into: [
        { courseId: batch.id, assignments: both },
        { courseId: third.id, assignments: both.slice(0, 1) },
      ],
    });
    expect(copies).toHaveLength(3);
    const rows = await inBatch();
    expect(rows.map(({ title }) => title)).toEqual([
      room.assignment.title,
      second.title,
    ]);
    // A date in the past would make the work late from the first minute.
    expect(rows.map(({ dueDate }) => dueDate)).toEqual([null, null]);
    expect(rows.map(({ classId }) => classId)).toEqual([null, null]);
  });

  it("copies once, however often the same request arrives", async () => {
    const input = copyOf([{ id: room.assignment.id, classId: classes[0]!.id }]);
    const answers = await Promise.all(
      [1, 2, 3].map(() => instructor.attachments.copyAssignments(input)),
    );
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(
      1,
    );
    expect(await inBatch()).toHaveLength(1);

    // Another tab, another key: the assignment is there already.
    await expectError(
      instructor.attachments.copyAssignments({
        ...input,
        idempotencyKey: randomUUID(),
      }),
      "CONFLICT",
    );
    expect(await inBatch()).toHaveLength(1);
  });

  it("copies nothing when one of them cannot be copied", async () => {
    const good = { id: room.assignment.id, classId: classes[0]!.id };
    const other = await createAssignment(room.cls);
    const elsewhere = await createAssignment(classes[0]!);
    for (const bad of [
      { id: other.id, classId: room.cls.id },
      { id: elsewhere.id, classId: null },
      { id: "unknown", classId: null },
    ]) {
      await expectError(
        instructor.attachments.copyAssignments(copyOf([good, bad])),
        "NOT_FOUND",
      );
    }
    const titles = (await inBatch()).map(({ title }) => title);
    expect(titles).toEqual([elsewhere.title]);
  });

  it("says nothing in the chat of the course", async () => {
    await db.chatGroup.create({
      data: {
        name: "Batch",
        type: "COURSE",
        courseId: batch.id,
        createdById: room.instructor.id,
      },
    });
    await instructor.attachments.copyAssignments(
      copyOf([{ id: room.assignment.id, classId: null }]),
    );
    expect(
      await db.message.count({ where: { group: { courseId: batch.id } } }),
    ).toBe(0);
  });
});

describe("taking a copy back", () => {
  const copied = async () => {
    const input = copyOf([{ id: room.assignment.id, classId: classes[0]!.id }]);
    const { copies } = await instructor.attachments.copyAssignments(input);
    return { input, id: copies[0]!.id };
  };
  const undo = (input: Input) =>
    instructor.attachments.undoCopyAssignments(input);

  it("removes the copies and nothing else", async () => {
    const { input } = await copied();
    const own = await createAssignment(classes[0]!);
    expect(await undo(input)).toEqual({ deleted: 1 });
    expect(await undo(input)).toEqual({ deleted: 0 });
    expect((await inBatch()).map(({ id }) => id)).toEqual([own.id]);
    expect(
      await db.attachment.count({ where: { id: room.assignment.id } }),
    ).toBe(1);
  });

  it("is refused once a student has handed in or started", async () => {
    const enrolment = await db.enrolledUsers.findFirstOrThrow({
      where: { courseId: batch.id, username: room.outsider.username },
    });
    const first = await copied();
    await createSubmission(enrolment, { id: first.id });
    await expectError(undo(first.input), "CONFLICT");
    await db.submission.deleteMany({ where: { attachmentId: first.id } });

    await db.playgroundDraft.create({
      data: {
        userId: room.outsider.id,
        key: `${ASSIGNMENT_DRAFT}${first.id}`,
        files: { "/App.js": "mine" },
      },
    });
    await expectError(undo(first.input), "CONFLICT");
    expect(await inBatch()).toHaveLength(1);
  });
});

describe("what can be copied", () => {
  const options = (from = room.course.id, into = [batch.id]) =>
    instructor.attachments.getCopyOptions({
      fromCourseId: from,
      intoCourseIds: into,
    });

  it("suggests the class with the same number", async () => {
    const later = await createClass(room.course);
    const last = await createClass(room.course);
    const second = await createAssignment(later, { submissionMode: "SANDBOX" });
    const third = await createAssignment(last);
    await instructor.attachments.updateAttachmentSandboxTemplate({
      id: second.id,
      sandboxTemplate: template,
    });

    const { from, into, assignments } = await options();
    expect(from).toEqual({ id: room.course.id, title: room.course.title });
    expect(into).toMatchObject([
      {
        id: batch.id,
        classes: classes.map(({ id }, position) => ({
          id,
          number: position + 1,
        })),
      },
    ]);
    expect(assignments.map(({ id }) => id)).toEqual([
      third.id,
      second.id,
      room.assignment.id,
    ]);
    expect(assignments[1]).toMatchObject({
      class: { id: later.id, number: 2 },
      tests: 1,
      hasStarterCode: true,
      into: [{ suggestedClassId: classes[1]!.id, alreadyThere: null }],
    });
    expect(assignments[0]).toMatchObject({
      class: { number: 3 },
      tests: 0,
      hasStarterCode: false,
      into: [{ suggestedClassId: null }],
    });
    expect(JSON.stringify(assignments)).not.toContain("secret");
  });

  it("shows what is already there", async () => {
    await instructor.attachments.copyAssignments(
      copyOf([{ id: room.assignment.id, classId: classes[1]!.id }]),
    );
    const { assignments } = await options();
    expect(assignments[0]!.into[0]!.alreadyThere).toMatchObject({
      class: { id: classes[1]!.id, number: 2 },
    });
  });

  it("lists the courses that have assignments", async () => {
    const sources = (into: string) =>
      instructor.attachments.getCopySources({ intoCourseIds: [into] });
    expect(await sources(batch.id)).toEqual([
      { id: room.course.id, title: room.course.title, assignments: 1 },
    ]);
    expect(await sources(room.course.id)).toEqual([]);
  });
});

describe("who may copy", () => {
  const calls = (
    api: Api,
    from: string,
    into: string,
    assignmentId: string,
  ) => {
    const input = {
      ...copyOf([{ id: assignmentId, classId: null }], into),
      fromCourseId: from,
    };
    return [
      () => api.attachments.getCopySources({ intoCourseIds: [into] }),
      () =>
        api.attachments.getCopyOptions({
          fromCourseId: from,
          intoCourseIds: [into],
        }),
      () => api.attachments.copyAssignments(input),
      () => api.attachments.undoCopyAssignments(input),
    ];
  };

  it("is nobody without staff rights", async () => {
    await enroll(room.mentor, batch);
    await enroll(room.student, batch);
    for (const user of [room.mentor, room.student]) {
      const api = await as(user);
      for (const call of calls(
        api,
        room.course.id,
        batch.id,
        room.assignment.id,
      )) {
        await expectDenied(call());
      }
    }
  });

  it("is nobody from another college, in either direction", async () => {
    const other = await createClassroom();
    const copy = (api: Api, from: Classroom, into: string) =>
      api.attachments.copyAssignments({
        ...copyOf([{ id: from.assignment.id, classId: null }], into),
        fromCourseId: from.course.id,
      });
    const stranger = await as(other.instructor);
    for (const call of calls(
      stranger,
      room.course.id,
      batch.id,
      room.assignment.id,
    )) {
      await expectDenied(call());
    }
    await expectDenied(copy(stranger, room, other.course.id));
    await expectDenied(copy(stranger, other, batch.id));

    // Someone who runs a course in each still cannot mix them.
    await db.course.update({
      where: { id: other.course.id },
      data: { courseAdmins: { connect: { id: room.instructor.id } } },
    });
    await expectDenied(copy(instructor, room, other.course.id));
    await expectDenied(copy(instructor, other, batch.id));
    const sources = await instructor.attachments.getCopySources({
      intoCourseIds: [batch.id],
    });
    expect(sources.map(({ id }) => id)).toEqual([room.course.id]);
  });

  it("is only staff who run both courses", async () => {
    const nowhere = await createUser(null, { role: "INSTRUCTOR" });
    const organization = await createOrganization();
    const guest = await createUser(organization, { role: "INSTRUCTOR" });
    await db.course.update({
      where: { id: room.course.id },
      data: { courseAdmins: { connect: { id: guest.id } } },
    });
    for (const user of [nowhere, guest]) {
      await expectDenied(
        (await as(user)).attachments.copyAssignments(
          copyOf([{ id: room.assignment.id, classId: null }]),
        ),
      );
    }
    expect(await inBatch()).toHaveLength(0);
  });
});
