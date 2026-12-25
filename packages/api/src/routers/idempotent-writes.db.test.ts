import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";

import type { TRPCContext } from "../trpc";

vi.mock("server-only", () => ({}));
vi.mock("@tutly/storage", () => ({
  readSandpackTemplate: vi.fn().mockResolvedValue(null),
  readSubmission: vi.fn().mockResolvedValue({}),
  writeSubmission: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../lib/runner-client", () => ({
  enqueueTestRun: vi.fn().mockResolvedValue({ ok: true }),
  enqueueTestRunBatch: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const url = process.env.TEST_DATABASE_URL;
const isMissing = !url && !process.env.CI;
const tag = randomUUID().slice(0, 8);
const key = () => randomUUID();

describe.skipIf(isMissing)("double submits against a real database", () => {
  let db: Db;
  let as: (
    user: SessionUser,
  ) => ReturnType<(typeof import("../root"))["createCaller"]>;
  let teacher: SessionUser;
  let student: SessionUser;
  let courseId: string;
  let classId: string;
  let groupId: string;

  const newAssignment = (maxSubmissions: number) =>
    db.attachment.create({
      data: {
        title: `Assignment ${tag}`,
        attachmentType: "ASSIGNMENT",
        submissionMode: "SANDBOX",
        maxSubmissions,
        courseId,
        classId,
      },
    });

  const submit = (assignmentId: string, idempotencyKey?: string) =>
    as(student).submissions.createSubmission({
      assignmentDetails: {
        id: assignmentId,
        // A client could send anything here; the stored limit must win.
        maxSubmissions: 99,
        class: { courseId },
      },
      files: { "/index.html": { code: "<p>hi</p>" } },
      mentorDetails: { mentor: { username: teacher.username } },
      idempotencyKey,
    });

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url);
    ({ db } = await import("@tutly/db"));
    const { createCaller } = await import("../root");
    as = (user) =>
      createCaller({
        db,
        session: { user, session: null },
        token: null,
        source: "test",
        headers: new Headers(),
        authMethod: "session",
      } satisfies TRPCContext);

    const organization = await db.organization.create({
      data: { name: `Org ${tag}`, orgCode: `org-${tag}` },
    });
    const newUser = async (name: string, role: "INSTRUCTOR" | "STUDENT") => {
      const user = await db.user.create({
        data: {
          name,
          username: `${name}-${tag}`,
          email: `${name}-${tag}@example.com`,
          role,
          organizationId: organization.id,
        },
      });
      return { ...user, organization, adminForCourses: [] } as SessionUser;
    };
    teacher = await newUser("teacher", "INSTRUCTOR");
    student = await newUser("student", "STUDENT");

    const course = await db.course.create({
      data: { title: `Course ${tag}`, createdById: teacher.id },
    });
    courseId = course.id;
    await db.enrolledUsers.create({
      data: {
        username: student.username,
        courseId,
        mentorUsername: teacher.username,
      },
    });
    const cls = await db.class.create({
      data: {
        title: `Class ${tag}`,
        course: { connect: { id: courseId } },
        video: { create: { videoType: "YOUTUBE" } },
      },
    });
    classId = cls.id;
    const group = await db.chatGroup.create({
      data: {
        name: `Group ${tag}`,
        type: "CUSTOM",
        createdById: teacher.id,
        members: { create: [{ userId: student.id }, { userId: teacher.id }] },
      },
    });
    groupId = group.id;
  });

  afterAll(async () => {
    const users = { in: [teacher.id, student.id] };
    await db.chatGroup.deleteMany({ where: { id: groupId } });
    await db.point.deleteMany({
      where: { submissions: { assignment: { courseId } } },
    });
    await db.submission.deleteMany({ where: { assignment: { courseId } } });
    await db.attendance.deleteMany({ where: { classId } });
    await db.attachment.deleteMany({ where: { courseId } });
    await db.class.deleteMany({ where: { courseId } });
    await db.enrolledUsers.deleteMany({ where: { courseId } });
    await db.course.deleteMany({ where: { id: courseId } });
    await db.events.deleteMany({ where: { causedById: users } });
    await db.user.deleteMany({ where: { id: users } });
    await db.organization.deleteMany({ where: { orgCode: `org-${tag}` } });
    await db.$disconnect();
    vi.unstubAllEnvs();
  });

  it("never exceeds the submission limit, even without a key", async () => {
    const { id } = await newAssignment(1);
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => submit(id)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.submission.count({ where: { attachmentId: id } })).toBe(1);
  });

  it("creates one submission and one test run per key", async () => {
    const { id } = await newAssignment(5);
    const sameKey = key();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => submit(id, sameKey)),
    );
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
    expect(
      await db.submissionTestRun.count({ where: { assignmentId: id } }),
    ).toBe(1);

    await submit(id, key());
    expect(await db.submission.count({ where: { attachmentId: id } })).toBe(2);
  });

  it("queues one rerun however often the button is pressed", async () => {
    const { id } = await newAssignment(1);
    const submission = await submit(id);
    await db.submissionTestRun.updateMany({
      where: { submissionId: submission.id },
      data: { status: "PASSED" },
    });
    const runs = await Promise.all(
      Array.from({ length: 5 }, () =>
        as(teacher).testRuns.enqueueOfficial({ submissionId: submission.id }),
      ),
    );
    expect(new Set(runs.map((r) => r.id)).size).toBe(1);
    expect(runs[0]?.attempt).toBe(2);
  });

  it("starts one bulk rerun when two arrive together", async () => {
    const { id } = await newAssignment(1);
    await submit(id);
    const results = await Promise.allSettled([
      as(teacher).testRuns.rerunAllForAssignment({ assignmentId: id }),
      as(teacher).testRuns.rerunAllForAssignment({ assignmentId: id }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
  });

  it("stores a score once and records one evaluation", async () => {
    const { id } = await newAssignment(1);
    const submission = await submit(id);
    const grade = (score: number) =>
      as(teacher).points.addPoints({
        submissionId: submission.id,
        marks: [{ category: "OTHER", score }],
      });
    await Promise.all([grade(7), grade(7), grade(7)]);
    const where = { eventCategoryDataId: submission.id } as const;
    const evaluations = () =>
      db.events.count({
        where: { ...where, eventCategory: "ASSIGNMENT_EVALUATION" },
      });
    expect(await evaluations()).toBe(1);

    await grade(9);
    expect(await evaluations()).toBe(2);
    const points = await db.point.findMany({
      where: { submissionId: submission.id },
    });
    expect(points.map((p) => p.score)).toEqual([9]);
  });

  it("accepts the same attendance sheet twice and refuses another", async () => {
    const upload = (Duration: number) =>
      as(teacher).attendances.postAttendance({
        classId,
        data: [{ username: student.username, Duration }],
        maxInstructionDuration: 30,
      });
    const results = await Promise.all([upload(45), upload(45)]);
    expect(results).toEqual([{ count: 1 }, { count: 1 }]);
    await expect(upload(20)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("sends a chat message once per key", async () => {
    const send = (idempotencyKey?: string) =>
      as(student).chat.sendMessage({ groupId, content: "ok", idempotencyKey });
    const sameKey = key();
    const sent = await Promise.all([send(sameKey), send(sameKey)]);
    expect(sent[0].id).toBe(sent[1].id);
    await send(key());
    await send();
    expect(await db.message.count({ where: { groupId } })).toBe(3);
  });
});
