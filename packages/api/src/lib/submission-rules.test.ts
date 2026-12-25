import { TRPCError } from "@trpc/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";

import type { SessionContext, TRPCContext } from "../trpc";
import { appRouter } from "../root";
import { createCallerFactory } from "../trpc";
import { trustedTestResults, withoutTemplateFiles } from "./submission-rules";

const storage = vi.hoisted(() => ({
  readSandpackTemplate: vi.fn(),
  readSubmission: vi.fn(),
  writeSubmission: vi.fn(),
}));
const attachmentRow = vi.hoisted(() => vi.fn());
vi.mock("@tutly/storage", () => storage);
vi.mock("@tutly/db", () => ({
  db: { attachment: { findUnique: attachmentRow } },
}));
vi.mock("./runner-client", () => ({ enqueueTestRun: vi.fn() }));
vi.mock("./workspace-artifacts", () => ({
  getArtifactDownloadUrl: vi.fn().mockResolvedValue("https://files/x"),
}));

const COURSE = {
  id: "course-1",
  createdById: "INS",
  createdBy: { organizationId: "org-1" },
  courseAdmins: [],
};
const ASSIGNMENT = {
  id: "assignment-1",
  courseId: "course-1",
  course: COURSE,
  class: { id: "class-1", courseId: "course-1", course: COURSE },
  maxSubmissions: 1,
  submissionMode: "HTML_CSS_JS",
  submissions: [],
};
const SUBMISSION = {
  id: "submission-1",
  attachmentId: ASSIGNMENT.id,
  assignment: ASSIGNMENT,
  enrolledUser: { username: "STU", mentorUsername: "MEN" },
};

function setup(username: string, role: Role, overrides: object = {}) {
  const user = {
    id: username,
    username,
    role,
    organizationId: "org-1",
    organization: { id: "org-1" },
    adminForCourses: [],
  } as unknown as SessionUser;

  const db = {
    attachment: {
      findUnique: vi.fn().mockResolvedValue(ASSIGNMENT),
      findUniqueOrThrow: vi.fn().mockResolvedValue(ASSIGNMENT),
    },
    course: { findUnique: vi.fn().mockResolvedValue(COURSE) },
    enrolledUsers: {
      count: vi.fn().mockResolvedValue(1),
      findFirst: vi.fn().mockResolvedValue({ id: "enrolment-1" }),
    },
    submission: {
      findUnique: vi.fn().mockResolvedValue(SUBMISSION),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn(({ data }: { data: object }) => Promise.resolve(data)),
    },
    submissionTestRun: {
      create: vi.fn(({ data }: { data: object }) => Promise.resolve(data)),
    },
    submissionReview: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn(),
    },
    assignmentTestCase: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    assignmentArtifact: {
      findUnique: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      update: vi.fn().mockResolvedValue({}),
    },
    serviceConnection: { count: vi.fn().mockResolvedValue(0) },
    point: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn() },
    events: { create: vi.fn() },
    $executeRaw: vi.fn(),
    $transaction: (run: (tx: unknown) => unknown) => run(db),
    ...overrides,
  };

  const api = createCallerFactory(appRouter)({
    db: db as unknown as TRPCContext["db"],
    session: { user, session: {} } as unknown as SessionContext,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
  });
  return { api, db };
}

async function codeOf(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    return error instanceof TRPCError ? error.code : String(error);
  }
  return "OK";
}

beforeEach(() => {
  vi.clearAllMocks();
  attachmentRow.mockResolvedValue(ASSIGNMENT);
  storage.readSandpackTemplate.mockResolvedValue(null);
});

describe("creating a submission", () => {
  const input = {
    assignmentDetails: {
      id: ASSIGNMENT.id,
      maxSubmissions: 99,
      class: { courseId: "course-2" },
    },
    files: { "/index.html": "<p>hi</p>" },
    mentorDetails: { mentor: { username: "MEN" } },
  };

  it("uses the assignment's own course and limit", async () => {
    const { api, db } = setup("STU", "STUDENT");
    db.submission.findUnique.mockResolvedValue(null);
    await api.submissions.createSubmission(input);
    expect(db.enrolledUsers.findFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { username: "STU", courseId: "course-1" },
      }),
    );
    expect(db.submission.create).toHaveBeenCalledOnce();

    db.submission.count.mockResolvedValue(1);
    expect(await codeOf(() => api.submissions.createSubmission(input))).toBe(
      "BAD_REQUEST",
    );
    expect(storage.writeSubmission).toHaveBeenCalledOnce();
  });

  it("applies the same rules to links, over http or https", async () => {
    const { api, db } = setup("STU", "STUDENT");
    const submit = (externalLink: string) =>
      codeOf(() =>
        api.submissions.submitExternalLink({
          assignmentId: ASSIGNMENT.id,
          courseId: "course-2",
          maxSubmissions: 99,
          externalLink,
        }),
      );
    expect(await submit("https://example.com/work")).toBe("OK");
    expect(await submit("javascript:void(0)")).toBe("BAD_REQUEST");
    db.submission.count.mockResolvedValue(1);
    expect(await submit("https://example.com/work")).toBe("BAD_REQUEST");
  });

  it("needs an enrolment", async () => {
    const { api, db } = setup("STU", "STUDENT", {
      enrolledUsers: { findFirst: vi.fn().mockResolvedValue(null) },
    });
    db.submission.findUnique.mockResolvedValue(null);
    expect(await codeOf(() => api.submissions.createSubmission(input))).toBe(
      "FORBIDDEN",
    );
  });
});

describe("artifacts", () => {
  const artifact = (over: object) => ({
    id: "artifact-1",
    assignmentId: ASSIGNMENT.id,
    submissionId: null,
    createdById: "INS",
    kind: "STARTER",
    objectKey: "key",
    ...over,
  });
  const run = (
    who: [string, Role],
    action: "confirm" | "download",
    over: object,
  ) => {
    const { api, db } = setup(...who);
    db.assignmentArtifact.findUnique.mockResolvedValue(artifact(over));
    return codeOf(() =>
      action === "confirm"
        ? api.submissions.confirmWorkspaceArtifactUpload({
            artifactId: "artifact-1",
          })
        : api.submissions.getWorkspaceArtifactDownloadUrl({
            artifactId: "artifact-1",
          }),
    );
  };
  const own = { submissionId: SUBMISSION.id, createdById: "STU" };

  it.each<[[string, Role], object, string]>([
    [["STU", "STUDENT"], { ...own, kind: "SUBMISSION" }, "OK"],
    [["STU", "STUDENT"], {}, "FORBIDDEN"],
    [["INS", "INSTRUCTOR"], {}, "OK"],
    [["STU", "STUDENT"], { assignmentId: null }, "NOT_FOUND"],
  ])("%s confirms %o: %s", async (who, over, expected) => {
    expect(await run(who, "confirm", over)).toBe(expected);
  });

  it.each<[[string, Role], object, string]>([
    [["STU", "STUDENT"], {}, "OK"],
    [["STU", "STUDENT"], { ...own, kind: "AUTOSAVE" }, "OK"],
    [["STU", "STUDENT"], { ...own, kind: "TEST_REPORT" }, "NOT_FOUND"],
    [["MEN", "MENTOR"], { ...own, kind: "TEST_REPORT" }, "OK"],
    [["INS", "INSTRUCTOR"], { ...own, kind: "LOG" }, "OK"],
    [["STU", "STUDENT"], { kind: "TEST_REPORT" }, "FORBIDDEN"],
    [["STU", "STUDENT"], { assignmentId: null }, "NOT_FOUND"],
  ])("%s downloads %o: %s", async (who, over, expected) => {
    expect(await run(who, "download", over)).toBe(expected);
  });
});

describe("reported test results", () => {
  const report = {
    submissionId: SUBMISSION.id,
    results: [{ title: "a", passed: true, points: 500 }],
  };

  it("scores from the assignment's cases and asks for a review", async () => {
    const { api, db } = setup("STU", "STUDENT");
    db.assignmentTestCase.findMany.mockResolvedValue([
      { id: "case-1", points: 5 },
      { id: "case-2", points: 5 },
    ]);
    const run = await api.testRuns.runVisible(report);
    expect(run).toMatchObject({ score: 1, maxScore: 10 });
    expect(db.submissionReview.upsert.mock.calls[0]?.[0]).toMatchObject({
      create: { status: "NEEDS_REVIEW" },
      update: { status: "NEEDS_REVIEW" },
    });
  });

  it("never exceeds the maximum score", async () => {
    const { api, db } = setup("STU", "STUDENT");
    db.assignmentTestCase.findMany.mockResolvedValue([
      { id: "case-1", points: 1 },
      { id: "case-2", points: 1 },
    ]);
    const results = Array.from({ length: 9 }, (_, index) => ({
      title: `t${index}`,
      passed: true,
    }));
    const run = await api.testRuns.runVisible({ ...report, results });
    expect(run).toMatchObject({ score: 2, maxScore: 2 });
  });

  it.each(["manual_override", "runner-orchestrator"])(
    "keeps a %s score",
    async (source) => {
      const { api, db } = setup("STU", "STUDENT");
      db.point.findUnique.mockResolvedValue({ source });
      await api.testRuns.runVisible(report);
      expect(db.point.upsert).not.toHaveBeenCalled();
      expect(db.submissionReview.upsert).not.toHaveBeenCalled();
    },
  );

  it("keeps a finished review", async () => {
    const { api, db } = setup("STU", "STUDENT");
    db.submissionReview.findUnique.mockResolvedValue({ status: "REVIEWED" });
    await api.testRuns.runVisible(report);
    expect(db.point.upsert).not.toHaveBeenCalled();
  });

  it("comes from the enrolled student with their own references", async () => {
    const mentor = setup("MEN", "MENTOR");
    expect(await codeOf(() => mentor.api.testRuns.runVisible(report))).toBe(
      "FORBIDDEN",
    );
    const student = setup("STU", "STUDENT");
    for (const extra of [
      { serviceConnectionId: "other" },
      { reportArtifactId: "other" },
    ]) {
      expect(
        await codeOf(() =>
          student.api.testRuns.runVisible({ ...report, ...extra }),
        ),
      ).toBe("NOT_FOUND");
    }
  });

  it("drops unknown and repeated case ids", () => {
    expect(
      trustedTestResults(
        [
          { testCaseId: "a", points: 9 },
          { testCaseId: "a" },
          { testCaseId: "zzz" },
          {},
        ],
        [{ id: "a" }],
      ),
    ).toEqual([{ testCaseId: "a" }, {}]);
  });
});

describe("templates", () => {
  const paths = async (username: string, role: Role) => {
    storage.readSandpackTemplate.mockResolvedValue({
      files: {
        "/App.js": "app",
        "/solution/App.js": "answer",
        "/checks.test.js": { code: "x", hidden: true },
      },
    });
    const { assignment } = await setup(
      username,
      role,
    ).api.assignments.getAssignmentDetailsForSubmission({ id: ASSIGNMENT.id });
    const template = JSON.parse(
      Buffer.from(assignment.sandboxTemplate!, "base64").toString("utf-8"),
    ) as { files: object };
    return Object.keys(template.files);
  };

  it("follow the viewer's role", async () => {
    expect(await paths("STU", "STUDENT")).toEqual(["/App.js"]);
    expect(await paths("INS", "INSTRUCTOR")).toHaveLength(3);
  });

  it("report only whether a template exists", () => {
    expect(
      withoutTemplateFiles({ id: "1", sandboxTemplate: "abc" }),
    ).toMatchObject({ id: "1", sandboxTemplate: "", hiddenTestFiles: null });
    expect(
      withoutTemplateFiles({ sandboxTemplate: null }).sandboxTemplate,
    ).toBeNull();
  });
});
