import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createSubmission,
  uid,
} from "./harness/factories";
import { as } from "./harness/session";

async function createScene() {
  const room = await createClassroom();
  const outsideClass = {
    classId: null,
    submissionMode: "EXTERNAL_LINK",
  } as const;
  const test = await createAssignment(room.cls, {
    ...outsideClass,
    title: `Secret test ${uid()}`,
    attachmentType: "TEST",
    paper: { parts: [] },
  });
  const exercise = await createAssignment(room.cls, {
    ...outsideClass,
    title: `Secret exercise ${uid()}`,
    courseId: null,
    partOfId: test.id,
  });
  const work = await createSubmission(room.enrollment, test);
  const solved = await createSubmission(room.enrollment, exercise);
  const testCase = await db.assignmentTestCase.create({
    data: { assignmentId: exercise.id, title: "Hidden", command: "run" },
  });
  return {
    ...room,
    testCase,
    targets: {
      test: { assignmentId: test.id, submissionId: work.id },
      "exercise in a test": {
        assignmentId: exercise.id,
        submissionId: solved.id,
      },
    },
    titles: [test.title, exercise.title],
    apis: {
      student: await as(room.student),
      classmate: await as(room.classmate),
      mentor: await as(room.mentor),
      instructor: await as(room.instructor),
    },
  };
}

type Scene = Awaited<ReturnType<typeof createScene>>;
interface Target {
  assignmentId: string;
  submissionId: string;
}

const artifact = { fileName: "work.zip" };

const byAssignment: Record<
  string,
  (api: Api, target: Target, scene: Scene) => Promise<unknown>
> = {
  "assignments.getAssignmentDetailsForSubmission": (api, { assignmentId }) =>
    api.assignments.getAssignmentDetailsForSubmission({ id: assignmentId }),
  "assignments.getAssignmentDetailData": (api, { assignmentId }) =>
    api.assignments.getAssignmentDetailData({ assignmentId }),
  "assignments.getAssignmentEvaluateData": (api, { assignmentId }) =>
    api.assignments.getAssignmentEvaluateData({ assignmentId }),
  "assignments.listMissingStudents": (api, { assignmentId }) =>
    api.assignments.listMissingStudents({ assignmentId }),
  "assignments.listSubmissionsToReview": (api, { assignmentId }) =>
    api.assignments.listSubmissionsToReview({ assignmentId }),
  "assignments.updateWorkspaceConfig": (api, { assignmentId }) =>
    api.assignments.updateWorkspaceConfig({ assignmentId }),
  "assignments.createWorkspaceStarterUpload": (api, { assignmentId }) =>
    api.assignments.createWorkspaceStarterUpload({ assignmentId, artifact }),
  "attachments.updateAttachment": (api, { assignmentId }) =>
    api.attachments.updateAttachment({
      id: assignmentId,
      title: "Mine now",
      attachmentType: "ASSIGNMENT",
      submissionMode: "EXTERNAL_LINK",
    }),
  "attachments.updateAttachmentSandboxTemplate": (api, { assignmentId }) =>
    api.attachments.updateAttachmentSandboxTemplate({
      id: assignmentId,
      sandboxTemplate: {},
    }),
  "attachments.linkAssignmentToClass": (api, { assignmentId }, room) =>
    api.attachments.linkAssignmentToClass({
      attachmentId: assignmentId,
      classId: room.cls.id,
      courseId: room.course.id,
    }),
  "attachments.deleteAttachment": (api, { assignmentId }) =>
    api.attachments.deleteAttachment({ id: assignmentId }),
  "submissions.createSubmission": (api, { assignmentId }, room) =>
    api.submissions.createSubmission({
      assignmentDetails: {
        id: assignmentId,
        maxSubmissions: 5,
        class: { courseId: room.course.id },
      },
      files: { "/index.html": "<p>hi</p>" },
      mentorDetails: { mentor: { username: room.mentor.username } },
    }),
  "submissions.submitExternalLink": (api, { assignmentId }, room) =>
    api.submissions.submitExternalLink({
      assignmentId,
      maxSubmissions: 5,
      externalLink: "https://example.test/work",
      courseId: room.course.id,
    }),
  "submissions.startWorkspace": (api, { assignmentId }) =>
    api.submissions.startWorkspace({ assignmentId }),
  "submissions.submitWorkspace": (api, { assignmentId }) =>
    api.submissions.submitWorkspace({ assignmentId }),
  "testRuns.rerunAllForAssignment": (api, { assignmentId }) =>
    api.testRuns.rerunAllForAssignment({ assignmentId }),
  "drafts.save": (api, { assignmentId }) =>
    api.drafts.save({
      place: { assignmentId },
      files: { "main.py": "print(1)" },
      basedOn: null,
    }),
  "vscode.resolveConfig": (api, { assignmentId }) =>
    api.vscode.resolveConfig({ assignmentId, config: null }),
  "agent.assignments.get": (api, { assignmentId }) =>
    api.agent.assignments.get({ assignmentId }),
  "agent.assignments.upsert": (api, { assignmentId }) =>
    api.agent.assignments.upsert({
      assignmentId,
      title: "Mine now",
      dryRun: false,
    }),
  "agent.assignments.delete": (api, { assignmentId }) =>
    api.agent.assignments.delete({ assignmentId, dryRun: false }),
};

const bySubmission: typeof byAssignment = {
  "submissions.getSubmissionForPlayground": (api, { submissionId }) =>
    api.submissions.getSubmissionForPlayground({ submissionId }),
  "submissions.saveSnapshot": (api, { submissionId }) =>
    api.submissions.saveSnapshot({ submissionId, artifact }),
  "submissions.submitWorkspace": (api, { submissionId }) =>
    api.submissions.submitWorkspace({ submissionId }),
  "submissions.addOverallFeedback": (api, { submissionId }) =>
    api.submissions.addOverallFeedback({ submissionId, feedback: "Good" }),
  "submissions.deleteSubmission": (api, { submissionId }) =>
    api.submissions.deleteSubmission({ submissionId }),
  "testRuns.runVisible": (api, { submissionId }) =>
    api.testRuns.runVisible({ submissionId, results: [] }),
  "testRuns.enqueueOfficial": (api, { submissionId }) =>
    api.testRuns.enqueueOfficial({ submissionId }),
  "testRuns.getForSubmission": (api, { submissionId }) =>
    api.testRuns.getForSubmission({ submissionId }),
  "points.addPoints": (api, { submissionId }) =>
    api.points.addPoints({
      submissionId,
      marks: [{ category: "OTHER", score: 10 }],
    }),
  "reviews.updateReview": (api, { submissionId }) =>
    api.reviews.updateReview({ submissionId, manualScore: 10 }),
};

const lists: Record<string, (api: Api, scene: Scene) => Promise<unknown>> = {
  "assignments.getAssignmentsPageData": (api) =>
    api.assignments.getAssignmentsPageData(),
  "assignments.listAssignments": (api) => api.assignments.listAssignments({}),
  "attachments.getCourseAssignments": (api, room) =>
    api.attachments.getCourseAssignments({ courseId: room.course.id }),
  "agent.assignments.list": (api, room) =>
    api.agent.assignments.list({ courseId: room.course.id }),
  "agent.resolve.lookup": (api) =>
    api.agent.resolve.lookup({ query: "Secret" }),
  "search.globalSearch": (api) => api.search.globalSearch({ query: "Secret" }),
  "classes.getClassDetails": (api, room) =>
    api.classes.getClassDetails({ id: room.cls.id }),
};

describe("a test cannot be reached through the pages of assignments", () => {
  let scene: Scene;
  beforeAll(async () => {
    scene = await createScene();
  });

  const targets = ["test", "exercise in a test"] as const;
  const people = ["student", "classmate", "mentor", "instructor"] as const;
  const cases = [
    ...Object.entries(byAssignment),
    ...Object.entries(bySubmission).map(
      ([name, call]) => [`${name}, by submission`, call] as const,
    ),
  ];

  describe.each(targets)("%s", (target) => {
    it.each(cases)("%s", async (_, call) => {
      for (const person of people)
        await expectDenied(
          call(scene.apis[person], scene.targets[target], scene),
        );
    });

    it("sandbox.getSandboxPageData", async () => {
      const { assignmentId, submissionId } = scene.targets[target];
      for (const person of people) {
        const api = scene.apis[person];
        for (const input of [
          { assignmentId, submissionId: null },
          { assignmentId: null, submissionId },
        ])
          expect(await api.sandbox.getSandboxPageData(input)).toEqual({
            allowed: false,
          });
      }
    });
  });

  it.each(Object.entries(lists))("%s leaves it out", async (_, call) => {
    for (const person of ["student", "classmate"] as const) {
      const found = JSON.stringify(await call(scene.apis[person], scene));
      for (const title of scene.titles) expect(found).not.toContain(title);
    }
  });

  it("changed nothing on the way", async () => {
    const { test, "exercise in a test": exercise } = scene.targets;
    for (const { assignmentId, submissionId } of [test, exercise]) {
      const kept = await db.attachment.findUniqueOrThrow({
        where: { id: assignmentId },
        include: {
          submissions: { include: { points: true, review: true } },
          testRuns: true,
        },
      });
      expect(kept.title).toMatch(/^Secret/);
      expect(kept.testRuns).toEqual([]);
      expect(kept.submissions).toMatchObject([
        { id: submissionId, points: [], review: null, overallFeedback: null },
      ]);
    }
  });

  it("never brings its paper along unasked", async () => {
    const row = await db.attachment.findUniqueOrThrow({
      where: { id: scene.targets.test.assignmentId },
      include: { submissions: true },
    });
    expect(row).not.toHaveProperty("paper");
    expect(row.submissions[0]).not.toHaveProperty("sitting");
  });
});
