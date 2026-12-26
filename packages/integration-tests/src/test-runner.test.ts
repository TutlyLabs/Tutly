import { NextRequest } from "next/server";
import * as callbackRoute from "@/app/api/test-runner/callback/route";
import * as claimRoute from "@/app/api/test-runner/claim/route";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { compareResults } from "../../../apps/runner-orchestrator/src/compare-results";
import {
  PACKAGES_FILE,
  projectsOf,
} from "../../../apps/runner-orchestrator/src/projects";
import {
  mapDriverOutcome,
  mergeReports,
} from "../../../apps/runner-orchestrator/src/result-mapper";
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
        projects: {
          visible: { files: { "/App.js": "my answer" } },
          hidden: { files: { "/__hidden__/extra.test.js": "hidden test" } },
        },
      },
    });
    const { projects } = (
      claim.body as { run: { projects: Record<string, { files: object }> } }
    ).run;
    expect(Object.keys(projects.visible!.files)).not.toContain(
      "/__hidden__/extra.test.js",
    );
    expect(Object.keys(projects.hidden!.files)).not.toContain("/App.test.js");
    expect(await findRun(testRunId)).toMatchObject({ status: "RUNNING" });
    expect((await post(claimRoute, { testRunId })).body).toEqual({
      claimed: false,
    });
  });

  it("can be looked at again without changing anything", async () => {
    const { testRunId } = await submit();
    await post(claimRoute, { testRunId });
    await post(callbackRoute, { testRunId, status: "FAILED", results });
    const before = await findRun(testRunId);

    const { body } = await post(claimRoute, { testRunId, peek: true });
    expect(body).toMatchObject({
      claimed: false,
      run: { id: testRunId, submission: { data: { "/App.js": "my answer" } } },
    });
    expect(await findRun(testRunId)).toEqual(before);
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

describe("a test file hidden by its flag", () => {
  const saveTemplate = (sandboxTemplate: object) =>
    instructor.attachments.updateAttachmentSandboxTemplate({
      id: assignmentId,
      sandboxTemplate,
    });
  const files = {
    "/App.js": "starter",
    "/App.test.js": "real test",
    "/final.test.js": { code: "secret test", hidden: true },
    "/src/__hidden__/old.test.js": "secret test",
  };

  /** What the runner reports when every test file has one passing test. */
  const runAllTests = async (testRunId: string) => {
    const { body } = await post(claimRoute, { testRunId });
    const { run } = body as {
      run: { submission: { data: Record<string, unknown> } };
    };
    const report = mapDriverOutcome({
      ok: true,
      testsByPath: Object.fromEntries(
        Object.keys(run.submission.data)
          .filter((path) => path.includes(".test."))
          .map((path) => [path, [{ name: "passes", status: "pass" as const }]]),
      ),
    });
    return { testRunId, ...report, jestReport: report.raw };
  };

  const seenByStudent = async (submissionId: string) => {
    const [run] = await student.testRuns.getForSubmission({ submissionId });
    return run;
  };
  const onlyTheVisibleTest = {
    visiblePassed: 1,
    visibleTotal: 1,
    hiddenTotal: 0,
    outputSummary: { results: [{ title: "/App.test.js > passes" }] },
  };

  it("never shows its name to the student, but still counts", async () => {
    await saveTemplate({ template: "react", files });
    const { submissionId, testRunId } = await submit();
    const report = await runAllTests(testRunId);
    expect(report.results).toHaveLength(3);
    await post(callbackRoute, report);

    expect(await findRun(testRunId)).toMatchObject({
      status: "PASSED",
      visibleTotal: 1,
      hiddenPassed: 2,
      hiddenTotal: 2,
      score: 10,
    });
    const seen = await seenByStudent(submissionId);
    expect(seen).toMatchObject(onlyTheVisibleTest);
    expect(JSON.stringify(seen)).not.toMatch(/final|old\.test/);
    const [forStaff] = await instructor.testRuns.getForSubmission({
      submissionId,
    });
    expect(JSON.stringify(forStaff)).toContain("/final.test.js");
  });

  it("is not named in runs from before this rule", async () => {
    await saveTemplate({ template: "react", files });
    const { submissionId, testRunId } = await submit();
    await db.submissionTestRun.update({
      where: { id: testRunId },
      data: {
        status: "PASSED",
        visiblePassed: 2,
        visibleTotal: 2,
        outputSummary: {
          source: "runner-orchestrator",
          results: ["/App.test.js", "/final.test.js"].map((path) => ({
            title: `${path} > passes`,
            visibility: "VISIBLE",
            passed: true,
          })),
        },
      },
    });
    const seen = await seenByStudent(submissionId);
    expect(seen).toMatchObject(onlyTheVisibleTest);
    expect(JSON.stringify(seen)).not.toContain("final");
  });

  it("is not named by the error of a run", async () => {
    await saveTemplate({ template: "react", files });
    const { submissionId, testRunId } = await submit();
    await post(callbackRoute, {
      testRunId,
      status: "ERROR",
      errorMessage: "sandbox boot failed: /final.test.js: Unexpected token",
    });
    expect((await findRun(testRunId)).errorMessage).toContain("final.test.js");
    expect((await seenByStudent(submissionId))?.errorMessage).toBe(
      "The tests could not be run.",
    );
  });

  it("stays closed when the editor hides a second file", async () => {
    await saveTemplate({
      template: "react",
      files: { ...files, "/second.test.js": { code: "second secret" } },
      fileMeta: {
        "/final.test.js": { hidden: true },
        "/second.test.js": { hidden: true },
      },
    });
    const { assignment } =
      await student.assignments.getAssignmentDetailsForSubmission({
        id: assignmentId,
      });
    const template = Buffer.from(
      assignment.sandboxTemplate ?? "",
      "base64",
    ).toString();
    expect(template).toContain("real test");
    expect(template).not.toContain("secret");
  });
});

describe("the number of hidden tests", () => {
  it("is not told to students", async () => {
    await db.assignmentTestCase.createMany({
      data: (["VISIBLE", "HIDDEN", "HIDDEN"] as const).map((visibility) => ({
        assignmentId,
        visibility,
        title: "case",
        command: "npm test",
      })),
    });
    const { submissionId } = await submit();
    const run = await student.testRuns.runVisible({ submissionId });
    expect(run).toMatchObject({ hiddenTotal: 0 });

    const count = async (api: Api) => {
      const list = await api.agent.assignments.list({
        courseId: room.course.id,
      });
      return list.find(({ id }) => id === assignmentId)?.testCaseCount;
    };
    expect(await count(student)).toBe(1);
    expect(await count(instructor)).toBe(3);
  });
});

describe("comparing a stored run with a new one", () => {
  const stored = (status: string, ...passed: boolean[]) => ({
    status,
    outputSummary: {
      results: passed.map((ok, n) => ({ title: `test ${n}`, passed: ok })),
    },
  });
  const now = (status: "PASSED" | "FAILED", ...passed: boolean[]) => ({
    kind: "completed" as const,
    stderrTail: "",
    report: {
      status,
      raw: null,
      results: passed.map((ok, n) => ({
        title: `test ${n}`,
        file: "/App.test.js",
        visibility: "VISIBLE" as const,
        passed: ok,
      })),
    },
  });

  it("finds what is the same and what is not", () => {
    expect(
      compareResults(stored("FAILED", true, false), now("FAILED", true, false)),
    ).toMatchObject({ isSame: true, before: "1 of 2", now: "1 of 2" });
    expect(
      compareResults(stored("FAILED", true, false), now("FAILED", false, true)),
    ).toMatchObject({ isSame: false, nowPass: 1, nowFail: 1 });
    expect(
      compareResults(stored("PASSED", true), now("PASSED", true, true)),
    ).toMatchObject({ isSame: false, added: 1, missing: 0 });
    expect(
      compareResults(stored("PASSED", true), {
        kind: "timeout",
        stderrTail: "",
      }),
    ).toMatchObject({ isSame: false, missing: 1, now: "timeout" });
  });
});

describe("the report of a run with hidden tests", () => {
  const visible = mapDriverOutcome(
    {
      ok: true,
      testsByPath: { "/App.test.js": [{ name: "adds", status: "pass" }] },
    },
    "VISIBLE",
  );
  const project = {
    files: {
      "/App.js": { code: "it(works)" },
      "/final.test.js": { code: 'it("one", f); test.skip("two", f);' },
    },
  };
  const merged = (outcome: Parameters<typeof mapDriverOutcome>[0]) =>
    mergeReports(visible, { outcome, project });
  const passes = {
    ok: true,
    testsByPath: {
      "/final.test.js": [{ name: "one", status: "pass" as const }],
    },
  };

  it("has both, and calls every hidden test hidden", () => {
    expect(merged(passes)).toMatchObject({
      status: "PASSED",
      results: [
        { title: "/App.test.js > adds", visibility: "VISIBLE", passed: true },
        { title: "/final.test.js > one", visibility: "HIDDEN", passed: true },
      ],
    });
  });

  it("counts hidden tests as failed when they could not be run", () => {
    const { status, results } = merged({ ok: true, timedOut: true });
    expect(status).toBe("FAILED");
    expect(results.map(({ passed }) => passed)).toEqual([true, false, false]);
    expect(results.slice(1)).toMatchObject([
      { visibility: "HIDDEN", title: "Hidden test 1" },
      { visibility: "HIDDEN", title: "Hidden test 2" },
    ]);
  });

  it("does not count results of tools that did not work", () => {
    const { status, results } = merged({ ...passes, isTampered: true });
    expect(status).toBe("FAILED");
    expect(results[1]).toMatchObject({ passed: false, visibility: "HIDDEN" });
    expect(results[1]?.error).toMatch(/not counted/);
  });
});

describe("the projects of a run", () => {
  const run = (projects?: Parameters<typeof projectsOf>[0]["projects"]) => ({
    id: "run",
    submissionId: "submission",
    assignmentId: "assignment",
    projects,
    submission: { id: "submission", attachmentId: "assignment", data: {} },
    assignment: {
      id: "assignment",
      sandboxTemplate: Buffer.from(
        JSON.stringify({ template: "react", files: { "/App.js": "all" } }),
      ).toString("base64"),
    },
  });

  it("load what only the hidden tests need while there is a network", () => {
    const { visible, hidden } = projectsOf(
      run({
        visible: { files: { "App.js": 'import React from "react";' } },
        hidden: {
          files: {
            "App.js": 'import React from "react";',
            "/__hidden__/a.test.js": `
              import React from 'react';
              import "@testing-library/jest-dom/extend-expect";
              import { render } from "@testing-library/react";
              import App from "../App";
              const user = require("user-event");`,
          },
        },
      }),
    );
    expect(visible.files).toHaveProperty("/App.js");
    expect(visible.files[PACKAGES_FILE]?.code.split("\n")).toEqual([
      'import "@testing-library/jest-dom/extend-expect";',
      'import "@testing-library/react";',
      'import "user-event";',
      'it("has them", () => {});',
    ]);
    expect(hidden?.files).not.toHaveProperty(PACKAGES_FILE);
  });

  it("are one when the web app does not split them yet", () => {
    expect(projectsOf(run())).toEqual({
      visible: { template: "react", files: { "/App.js": { code: "all" } } },
      hidden: null,
    });
  });
});
