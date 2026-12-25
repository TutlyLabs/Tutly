import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api;
let mentor: Api;
let student: Api;

beforeEach(async () => {
  room = await createClassroom();
  [instructor, mentor, student] = await Promise.all([
    as(room.instructor),
    as(room.mentor),
    as(room.student),
  ]);
});

/** A second student of the same mentor. */
async function addMentee() {
  const user = await createUser(room.organization);
  return { user, enrollment: await enroll(user, room.course, room.mentor) };
}

describe("the assignment board", () => {
  it("counts each viewer's own share of the work", async () => {
    await createSubmission(room.enrollment, room.assignment, { STYLING: 4 });
    await createSubmission(room.classmateEnrollment, room.assignment);

    const board = async (api: Api) => {
      const { items } = await api.assignments.listAssignments({});
      return items.map(({ submissions, evaluated }) => [
        submissions,
        evaluated,
      ]);
    };
    expect(await board(instructor)).toEqual([[2, 1]]);
    expect(await board(mentor)).toEqual([[1, 1]]);
    expect(await board(student)).toEqual([[1, 1]]);
  });

  it("goes by marks or a closed review", async () => {
    const assignments = [room.assignment];
    for (let i = 0; i < 3; i++) {
      assignments.push(await createAssignment(room.cls));
    }
    const [marked, open, closed] = await Promise.all([
      createSubmission(room.enrollment, assignments[0]!, { STYLING: 0 }),
      createSubmission(room.enrollment, assignments[1]!),
      createSubmission(room.enrollment, assignments[2]!),
    ]);
    const review = { reviewerId: room.mentor.id };
    await db.submissionReview.createMany({
      data: [
        {
          ...review,
          submissionId: marked.id,
          assignmentId: assignments[0]!.id,
          status: "NEEDS_REVIEW",
        },
        {
          ...review,
          submissionId: open.id,
          assignmentId: assignments[1]!.id,
          status: "NEEDS_REVIEW",
        },
        {
          ...review,
          submissionId: closed.id,
          assignmentId: assignments[2]!.id,
          status: "REVIEWED",
        },
      ],
    });

    const listed = async (
      filter: "reviewed" | "unreviewed" | "submitted" | "not-submitted",
    ) => {
      const { items, total } = await student.assignments.listAssignments({
        filter,
      });
      expect(total).toBe(items.length);
      return items.map(({ id }) => id).sort();
    };
    const ids = (...indexes: number[]) =>
      indexes.map((i) => assignments[i]!.id).sort();
    expect(await listed("reviewed")).toEqual(ids(0, 2));
    expect(await listed("unreviewed")).toEqual(ids(1));
    expect(await listed("submitted")).toEqual(ids(0, 1, 2));
    expect(await listed("not-submitted")).toEqual(ids(3));
  });

  it("includes assignments linked only through a class or a course", async () => {
    await createAssignment(room.cls, { courseId: null });
    await createAssignment(room.cls, { classId: null });
    const { total, modes } = await student.assignments.listAssignments({});
    expect(total).toBe(3);
    expect(modes).toEqual([{ mode: "EXTERNAL_LINK", count: 3 }]);
  });

  it("hides unpublished courses from a student who names themselves", async () => {
    await db.course.update({
      where: { id: room.course.id },
      data: { isPublished: false },
    });
    const { username } = room.student;
    for (const input of [{}, { username }]) {
      const { total } = await student.assignments.listAssignments(input);
      expect(total).toBe(0);
    }
    const { total } = await mentor.assignments.listAssignments({ username });
    expect(total).toBe(1);
  });

  it("keeps one order across pages", async () => {
    for (let i = 0; i < 4; i++) await createAssignment(room.cls);
    const page = async (number: number) =>
      (
        await student.assignments.listAssignments({ page: number, limit: 2 })
      ).items.map(({ id }) => id);
    const all = await student.assignments.listAssignments({});
    expect([
      ...(await page(1)),
      ...(await page(2)),
      ...(await page(3)),
    ]).toEqual(all.items.map(({ id }) => id));
  });
});

describe("one student's assignments", () => {
  beforeEach(async () => {
    const { enrollment } = await addMentee();
    await createSubmission(room.enrollment, room.assignment, {
      STYLING: 3,
      OTHER: 4,
    });
    await createSubmission(enrollment, room.assignment, { STYLING: 9 });
  });

  it("show a mentor only that student's work", async () => {
    const { items, summary } = await mentor.assignments.listAssignments({
      username: room.student.username,
    });
    expect(items).toMatchObject([{ submissions: 1, attempts: [{}] }]);
    const marks = items[0]!.attempts[0]!.points.map(({ score }) => score);
    expect(marks.sort()).toEqual([3, 4]);
    expect(summary).toEqual({ total: 1, submitted: 1, reviewed: 1 });
  });

  it("show the same in the older procedure", async () => {
    const { sortedAssignments } =
      await mentor.assignments.getTutorStudentAssignmentsData({
        userId: room.student.username,
      });
    const submissions = sortedAssignments.flatMap(({ classes }) =>
      classes.flatMap(({ attachments }) =>
        attachments.flatMap((attachment) => attachment.submissions),
      ),
    );
    expect(submissions).toHaveLength(1);
  });

  it("are refused for another mentor's student and between students", async () => {
    const username = room.classmate.username;
    await expectDenied(mentor.assignments.listAssignments({ username }));
    await expectDenied(mentor.assignments.getStudentOverview({ username }));
    await expectDenied(student.assignments.listAssignments({ username }));
  });
});

describe("student progress", () => {
  it("is filtered, sorted and counted in the course", async () => {
    const second = await createAssignment(room.cls);
    const { user: idle } = await addMentee();
    await createSubmission(room.enrollment, room.assignment, { STYLING: 1 });
    await createSubmission(room.enrollment, second);
    await createSubmission(room.classmateEnrollment, room.assignment, {
      STYLING: 1,
    });

    const courseId = room.course.id;
    const progress = await instructor.assignments.listStudentProgress({
      courseId,
    });
    expect(progress).toMatchObject({
      total: 3,
      totalAssignments: 2,
      fullySubmitted: 1,
      noSubmissions: 1,
      items: [
        { username: room.student.username, submitted: 2, evaluated: 1 },
        { username: room.classmate.username, submitted: 1, evaluated: 1 },
        { username: idle.username, submitted: 0, evaluated: 0 },
      ],
    });

    const names = async (
      filter: "fully" | "partial" | "none" | "pending",
      api = instructor,
    ) => {
      const { items } = await api.assignments.listStudentProgress({
        courseId,
        filter,
      });
      return items.map(({ username }) => username);
    };
    expect(await names("fully")).toEqual([room.student.username]);
    expect(await names("partial")).toEqual([room.classmate.username]);
    expect(await names("none")).toEqual([idle.username]);
    expect(await names("pending")).toEqual([room.student.username]);
    expect(await names("partial", mentor)).toEqual([]);
  });

  it("goes by official test runs, not by what a student reports", async () => {
    const { id: submissionId } = await createSubmission(
      room.enrollment,
      room.assignment,
    );
    const official = await db.submissionTestRun.create({
      data: {
        submissionId,
        assignmentId: room.assignment.id,
        trigger: "official",
        status: "FAILED",
      },
    });
    const reported = await student.testRuns.runVisible({ submissionId });
    expect(reported.status).toBe("PASSED");

    const { items } = await mentor.assignments.listStudentProgress({
      courseId: room.course.id,
    });
    expect(items).toMatchObject([{ testsPassed: 0, testsFailed: 1 }]);
    const { submission } = await mentor.assignments.getAssignmentEvaluateData({
      assignmentId: room.assignment.id,
      submissionId,
      compact: true,
    });
    expect(submission?.testRuns).toMatchObject([{ id: official.id }]);
  });

  it("is refused for students", async () => {
    await expectDenied(
      student.assignments.listStudentProgress({ courseId: room.course.id }),
    );
    await expectDenied(
      student.assignments.listMissingStudents({
        assignmentId: room.assignment.id,
      }),
    );
    await expectDenied(
      student.assignments.listSubmissionsToReview({
        assignmentId: room.assignment.id,
      }),
    );
  });
});

describe("students who have not submitted", () => {
  it("are listed without staff, for a mentor only their own", async () => {
    const { user: idle } = await addMentee();
    await createSubmission(room.enrollment, room.assignment);
    const missing = async (api: Api) => {
      const { items } = await api.assignments.listMissingStudents({
        assignmentId: room.assignment.id,
      });
      return items.map(({ username }) => username);
    };
    expect(await missing(instructor)).toEqual(
      [room.classmate.username, idle.username].sort(),
    );
    expect(await missing(mentor)).toEqual([idle.username]);
  });
});

describe("submissions to review", () => {
  it("open on the page of the chosen submission", async () => {
    const { enrollment } = await addMentee();
    const submissions = [
      await createSubmission(room.enrollment, room.assignment, { STYLING: 2 }),
      await createSubmission(room.enrollment, room.assignment),
      await createSubmission(enrollment, room.assignment, { STYLING: 8 }),
    ];
    const list = (
      input: Omit<
        Parameters<typeof mentor.assignments.listSubmissionsToReview>[0],
        "assignmentId"
      >,
    ) =>
      mentor.assignments.listSubmissionsToReview({
        assignmentId: room.assignment.id,
        ...input,
      });

    expect(await list({ sort: "points" })).toMatchObject({
      total: 3,
      unevaluated: 1,
      items: [{ points: 8 }, { points: 2 }, { points: null }],
    });
    for (const { id } of submissions) {
      const { items } = await list({ limit: 1, submissionId: id });
      expect(items.map((item) => item.id)).toEqual([id]);
    }
    const own = await list({ username: room.student.username });
    expect(
      own.items.map((item) => [item.submissionIndex, item.submissionCount]),
    ).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });
});
