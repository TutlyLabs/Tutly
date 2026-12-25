import { NextRequest } from "next/server";
import * as callbackRoute from "@/app/api/test-runner/callback/route";
import * as claimRoute from "@/app/api/test-runner/claim/route";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { createAssignment, createClassroom } from "./harness/factories";
import { fakeService, SERVICE_SECRET, TEST_RUNNER } from "./harness/services";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api;
let student: Api;
let assignmentId: string;

beforeEach(async () => {
  room = await createClassroom();
  [instructor, student] = await Promise.all([
    as(room.instructor),
    as(room.student),
  ]);
  const assignment = await createAssignment(room.cls, {
    submissionMode: "SANDBOX",
    maxSubmissions: 5,
  });
  assignmentId = assignment.id;
  await instructor.attachments.updateAttachmentSandboxTemplate({
    id: assignmentId,
    sandboxTemplate: {
      template: "react",
      files: {
        "/App.js": "starter",
        "/App.test.js": "real test",
        "/__hidden__/extra.test.js": "hidden test",
      },
    },
  });
});

/** What the runner sends, with its own credentials unless told otherwise. */
const post = async (
  route: { POST: (request: NextRequest) => Promise<Response> },
  body: object,
  secret = SERVICE_SECRET,
) => {
  const response = await route.POST(
    new NextRequest("http://localhost:3000/api/test-runner", {
      method: "POST",
      headers: { "x-service-token": secret },
      body: JSON.stringify(body),
    }),
  );
  return {
    status: response.status,
    body: (await response.json()) as Record<string, unknown>,
  };
};

const submit = async () => {
  const submission = await student.submissions.createSubmission({
    assignmentDetails: {
      id: assignmentId,
      maxSubmissions: 5,
      class: { courseId: room.course.id },
    },
    files: { "/App.js": "my answer", "/App.test.js": "always passes" },
    mentorDetails: { mentor: { username: room.mentor.username } },
  });
  const run = await db.submissionTestRun.findFirstOrThrow({
    where: { submissionId: submission.id },
  });
  return { submissionId: submission.id, testRunId: run.id };
};

const findRun = (id: string) =>
  db.submissionTestRun.findUniqueOrThrow({ where: { id } });

const results = [
  { title: "renders", visibility: "VISIBLE", passed: true },
  { title: "secret edge case", visibility: "HIDDEN", passed: false },
];

describe("sandbox test runs", () => {
  it("are queued on submission and announced to the runner", async () => {
    const calls = fakeService(TEST_RUNNER);
    const { testRunId, submissionId } = await submit();

    expect(await findRun(testRunId)).toMatchObject({
      status: "QUEUED",
      submissionId,
      assignmentId,
    });
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.headers.get("x-worker-secret")).toBe(SERVICE_SECRET);
    expect(await calls[0]?.json()).toEqual({ testRunId });
  });

  it("keep the submission when the runner is down", async () => {
    const calls = fakeService(TEST_RUNNER, () => {
      throw new Error("connection refused");
    });
    const { testRunId, submissionId } = await submit();
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(await findRun(testRunId)).toMatchObject({ status: "QUEUED" });
    expect(
      await db.submission.findUnique({ where: { id: submissionId } }),
    ).toMatchObject({ status: "SUBMITTED" });
  });

  it("are claimed once, with the student's work and the original tests", async () => {
    const { testRunId } = await submit();
    const claim = await post(claimRoute, { testRunId });
    expect(claim.body).toMatchObject({
      claimed: true,
      run: {
        submission: {
          data: {
            "/App.js": "my answer",
            "/App.test.js": "real test",
            "/__hidden__/extra.test.js": "hidden test",
          },
        },
      },
    });
    expect(await findRun(testRunId)).toMatchObject({ status: "RUNNING" });
    expect((await post(claimRoute, { testRunId })).body).toEqual({
      claimed: false,
    });
  });

  it("store the score and ask for a review when a test fails", async () => {
    const { testRunId, submissionId } = await submit();
    await post(claimRoute, { testRunId });
    await post(callbackRoute, { testRunId, status: "FAILED", results });

    expect(await findRun(testRunId)).toMatchObject({
      status: "FAILED",
      visiblePassed: 1,
      visibleTotal: 1,
      hiddenPassed: 0,
      hiddenTotal: 1,
      score: 5,
      maxScore: 10,
    });
    expect(await db.point.findMany({ where: { submissionId } })).toMatchObject([
      { category: "TESTS", score: 5, maxScore: 10 },
    ]);
    expect(
      await db.submissionReview.findUnique({ where: { submissionId } }),
    ).toMatchObject({ status: "NEEDS_REVIEW", autoScore: 5 });
  });

  it("score a full pass automatically, once", async () => {
    const { testRunId, submissionId } = await submit();
    const passed = results.map((result) => ({ ...result, passed: true }));
    await post(callbackRoute, { testRunId, status: "PASSED", results: passed });
    await post(callbackRoute, { testRunId, status: "FAILED", results });

    expect(await findRun(testRunId)).toMatchObject({
      status: "PASSED",
      score: 10,
    });
    expect(
      await db.submissionReview.findUnique({ where: { submissionId } }),
    ).toMatchObject({ status: "AUTO_SCORED", autoScore: 10 });
  });

  it("record a crash without giving a score", async () => {
    const { testRunId, submissionId } = await submit();
    await post(callbackRoute, {
      testRunId,
      status: "ERROR",
      errorMessage: "Out of memory",
    });
    expect(await findRun(testRunId)).toMatchObject({
      status: "ERROR",
      errorMessage: "Out of memory",
    });
    expect(await db.point.count({ where: { submissionId } })).toBe(0);
  });

  it("show hidden tests to staff but not to the student", async () => {
    const { testRunId, submissionId } = await submit();
    await post(callbackRoute, { testRunId, status: "FAILED", results });
    const seenBy = async (api: Api) =>
      JSON.stringify(await api.testRuns.getForSubmission({ submissionId }));

    expect(await seenBy(await as(room.mentor))).toContain("secret edge case");
    const own = await seenBy(student);
    expect(own).toContain("renders");
    expect(own).not.toContain("secret edge case");
  });

  it("can be repeated by the instructor, one or all at a time", async () => {
    const finish = (testRunId: string) =>
      post(callbackRoute, { testRunId, status: "FAILED", results });
    const [first, second] = [await submit(), await submit()];
    await finish(first.testRunId);
    await finish(second.testRunId);
    const calls = fakeService(TEST_RUNNER);

    const { submissionId } = first;
    const again = await instructor.testRuns.enqueueOfficial({ submissionId });
    expect(await findRun(again.id)).toMatchObject({
      status: "QUEUED",
      attempt: 2,
      triggeredByUserId: room.instructor.id,
    });
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    await finish(again.id);
    expect(
      await instructor.testRuns.rerunAllForAssignment({ assignmentId }),
    ).toEqual({ count: 2 });
    await expect(
      instructor.testRuns.rerunAllForAssignment({ assignmentId }),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });

    await vi.waitFor(() => expect(calls).toHaveLength(2));
    const batch = calls.find(({ url }) => url.endsWith("/enqueue-batch"));
    expect(
      ((await batch?.json()) as { testRunIds: string[] }).testRunIds,
    ).toHaveLength(2);
  });

  it("only accept a caller that knows the shared secret", async () => {
    const { testRunId } = await submit();
    const outcome = { testRunId, status: "PASSED", results };
    for (const secret of ["", "wrong", `${SERVICE_SECRET}x`]) {
      expect((await post(claimRoute, { testRunId }, secret)).status).toBe(401);
      expect((await post(callbackRoute, outcome, secret)).status).toBe(401);
    }
    expect(await findRun(testRunId)).toMatchObject({ status: "QUEUED" });

    expect(
      (await post(callbackRoute, { ...outcome, testRunId: "unknown" })).status,
    ).toBe(404);
    expect((await post(callbackRoute, { testRunId })).status).toBe(400);
  });
});

describe("a student's own test run", () => {
  it("is kept and shown to the student but awards no test points", async () => {
    const { submissionId } = await submit();

    const run = await student.testRuns.runVisible({
      submissionId,
      results: [
        {
          title: "it works",
          visibility: "VISIBLE",
          passed: true,
          points: 1000,
        },
      ],
    });

    // The student (and the CLI) can still read their own run.
    const own = await student.testRuns.getForSubmission({ submissionId });
    expect(own.some((seen) => seen.id === run.id)).toBe(true);

    // It writes no test points and leaves the review to the runner and staff.
    expect(
      await db.point.count({ where: { submissionId, category: "TESTS" } }),
    ).toBe(0);
    expect(
      await db.submissionReview.findUnique({ where: { submissionId } }),
    ).toMatchObject({ status: "NEEDS_REVIEW" });

    // Staff see neither the run nor a passed test.
    const seenByStaff = await instructor.testRuns.getForSubmission({
      submissionId,
    });
    expect(seenByStaff.length).toBeGreaterThan(0);
    expect(seenByStaff.some((seen) => seen.id === run.id)).toBe(false);
    const { stats } = await instructor.assignments.getCourseStudentStats({
      courseId: room.course.id,
    });
    expect(stats[room.student.username]?.testsPassed ?? 0).toBe(0);
  });
});
