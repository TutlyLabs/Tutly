import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClass,
  createClassroom,
  createCourse,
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

const submitLink = (api: Api, assignment = room.assignment) =>
  api.submissions.submitExternalLink({
    assignmentId: assignment.id,
    courseId: room.course.id,
    maxSubmissions: assignment.maxSubmissions ?? 1,
    externalLink: "https://example.test/my-work",
  });

const submissionsOf = (assignmentId: string) =>
  db.submission.findMany({
    where: { attachmentId: assignmentId },
    include: { points: true, enrolledUser: true },
    orderBy: { createdAt: "asc" },
  });

describe("assignments", () => {
  it("are created on a class, updated and deleted", async () => {
    const dueDate = new Date("2030-01-31T12:00:00Z");
    const fields = {
      attachmentType: "ASSIGNMENT",
      submissionMode: "EXTERNAL_LINK",
      classId: room.cls.id,
      courseId: room.course.id,
      dueDate,
    } as const;
    const { id } = await instructor.attachments.createAttachment({
      ...fields,
      title: "Build a page",
      maxSubmissions: 3,
    });
    expect(await db.attachment.findUnique({ where: { id } })).toMatchObject({
      ...fields,
      title: "Build a page",
      maxSubmissions: 3,
    });

    await instructor.attachments.updateAttachment({
      ...fields,
      id,
      title: "Build two pages",
      maxSubmissions: 1,
    });
    expect(await db.attachment.findUnique({ where: { id } })).toMatchObject({
      title: "Build two pages",
      maxSubmissions: 1,
    });

    await instructor.attachments.deleteAttachment({ id });
    expect(await db.attachment.findUnique({ where: { id } })).toBeNull();
  });

  it("are due at the end of the day in India", async () => {
    const fields = {
      title: "Due on a day",
      attachmentType: "ASSIGNMENT",
      submissionMode: "EXTERNAL_LINK",
      classId: room.cls.id,
    } as const;
    const { id } = await instructor.attachments.createAttachment({
      ...fields,
      dueDate: new Date("2030-01-31"),
    });
    const dueDate = async () =>
      (await db.attachment.findUniqueOrThrow({ where: { id } })).dueDate;
    expect(await dueDate()).toEqual(new Date("2030-01-31T18:29:59Z"));

    await instructor.attachments.updateAttachment({
      ...fields,
      id,
      dueDate: new Date("2030-02-07"),
    });
    expect(await dueDate()).toEqual(new Date("2030-02-07T18:29:59Z"));

    await instructor.attachments.updateAttachment({ ...fields, id });
    expect(await dueDate()).toBeNull();
    await instructor.attachments.deleteAttachment({ id });
  });

  it("are kept, with a clear message, once a student has work in them", async () => {
    const workspace = await createAssignment(room.cls, {
      submissionMode: "WORKSPACE",
    });
    await student.submissions.startWorkspace({ assignmentId: workspace.id });
    await submitLink(student);
    await submitLink(await as(room.classmate));

    for (const [{ id }, attached] of [
      [room.assignment, "2 submissions"],
      [workspace, "1 unfinished draft"],
    ] as const) {
      const refusal = {
        code: "CONFLICT",
        message: expect.stringContaining(attached) as string,
      };
      await expect(
        instructor.attachments.deleteAttachment({ id }),
      ).rejects.toMatchObject(refusal);
      await expect(
        instructor.agent.assignments.delete({ assignmentId: id }),
      ).rejects.toMatchObject(refusal);
      expect(await submissionsOf(id)).not.toHaveLength(0);
    }
  });

  it("are listed for an enrolled student with only their own submissions", async () => {
    await submitLink(student);
    await createSubmission(room.classmateEnrollment, room.assignment);

    const listed = await student.attachments.getCourseAssignments({
      courseId: room.course.id,
    });
    const mine = listed.find(({ id }) => id === room.assignment.id);
    expect(mine?.submissions).toMatchObject([
      { enrolledUserId: room.enrollment.id },
    ]);
  });
});

describe("submitting", () => {
  it("stores the submission against the student's enrolment", async () => {
    await submitLink(student);
    expect(await submissionsOf(room.assignment.id)).toMatchObject([
      {
        status: "SUBMITTED",
        submissionLink: "https://example.test/my-work",
        enrolledUserId: room.enrollment.id,
        points: [],
      },
    ]);
  });

  it("allows resubmission up to the limit", async () => {
    const assignment = await createAssignment(room.cls, { maxSubmissions: 2 });
    await submitLink(student, assignment);
    await submitLink(student, assignment);
    await expect(submitLink(student, assignment)).rejects.toThrow();
    expect(await submissionsOf(assignment.id)).toHaveLength(2);
  });

  it("counts the limit per student", async () => {
    await submitLink(student);
    await submitLink(await as(room.classmate));
    expect(await submissionsOf(room.assignment.id)).toHaveLength(2);
  });

  it("refuses a student who is not enrolled", async () => {
    await expectDenied(submitLink(await as(room.outsider)));
    expect(await submissionsOf(room.assignment.id)).toHaveLength(0);
  });

  it("works for an enrolled student without a mentor", async () => {
    const newcomer = await createUser(room.organization);
    await enroll(newcomer, room.course);
    await submitLink(await as(newcomer));
    expect(await submissionsOf(room.assignment.id)).toHaveLength(1);
  });

  it("stores the files of an in-browser submission", async () => {
    const assignment = await createAssignment(room.cls, {
      submissionMode: "HTML_CSS_JS",
    });
    const files = { "/index.html": "<h1>Hello</h1>", "/index.js": "run()" };
    const { id } = await student.submissions.createSubmission({
      assignmentDetails: {
        id: assignment.id,
        maxSubmissions: 1,
        class: { courseId: room.course.id },
      },
      files,
      mentorDetails: { mentor: { username: room.mentor.username } },
    });

    expect(await submissionsOf(assignment.id)).toMatchObject([
      { id, status: "SUBMITTED", enrolledUserId: room.enrollment.id },
    ]);
    const opened = await mentor.submissions.getSubmissionForPlayground({
      submissionId: id,
    });
    expect(opened.initialFiles).toMatchObject(files);
  });

  it("takes work for an assignment without a class, from a student without a mentor", async () => {
    const newcomer = await createUser(room.organization);
    await enroll(newcomer, room.course);
    const api = await as(newcomer);
    const { id } = await createAssignment(room.cls, {
      submissionMode: "HTML_CSS_JS",
      classId: null,
    });
    const { assignment } =
      await api.assignments.getAssignmentDetailsForSubmission({ id });
    expect(assignment).toMatchObject({ id, class: null, submissions: [] });
    await api.submissions.createSubmission({
      assignmentDetails: assignment,
      files: { "/index.html": "<h1>Mine</h1>" },
    });
    expect(await submissionsOf(id)).toHaveLength(1);
  });
});

describe("workspace submissions", () => {
  it("move from in progress to submitted and ask for a review", async () => {
    const assignment = await createAssignment(room.cls, {
      submissionMode: "WORKSPACE",
    });
    const { submission } = await student.submissions.startWorkspace({
      assignmentId: assignment.id,
    });
    expect(await submissionsOf(assignment.id)).toMatchObject([
      { id: submission.id, status: "IN_PROGRESS" },
    ]);

    await student.submissions.submitWorkspace({ submissionId: submission.id });
    expect(await submissionsOf(assignment.id)).toMatchObject([
      { id: submission.id, status: "SUBMITTED" },
    ]);
    expect(
      await db.submissionReview.findUnique({
        where: { submissionId: submission.id },
      }),
    ).toMatchObject({ status: "NEEDS_REVIEW", assignmentId: assignment.id });

    await expect(
      student.submissions.startWorkspace({ assignmentId: assignment.id }),
    ).rejects.toThrow();
  });
});

describe("grading", () => {
  it.each([
    ["the student's mentor", () => mentor],
    ["the course instructor", () => instructor],
  ])("by %s stores one score per category", async (_label, grader) => {
    const { id } = await submitLink(student);
    await grader().points.addPoints({
      submissionId: id,
      marks: [
        { category: "RESPOSIVENESS", score: 7 },
        { category: "STYLING", score: 5 },
      ],
    });
    await grader().points.addPoints({
      submissionId: id,
      marks: [{ category: "STYLING", score: 9 }],
    });

    const points = await db.point.findMany({ where: { submissionId: id } });
    expect(
      Object.fromEntries(
        points.map(({ category, score }) => [category, score]),
      ),
    ).toEqual({ RESPOSIVENESS: 7, STYLING: 9 });
  });

  it("keeps a mark of zero, and removes a mark that was cleared", async () => {
    const { id } = await submitLink(student);
    const mark = (score: number | null) =>
      mentor.points.addPoints({
        submissionId: id,
        marks: [{ category: "OTHER", score }],
      });
    const stored = () =>
      db.point.findMany({
        where: { submissionId: id },
        select: { category: true, score: true },
      });

    await mark(null);
    expect(await stored()).toEqual([]);
    await mark(0);
    expect(await stored()).toEqual([{ category: "OTHER", score: 0 }]);
    await mark(7);
    await mark(0);
    expect(await stored()).toEqual([{ category: "OTHER", score: 0 }]);
    await mark(null);
    expect(await stored()).toEqual([]);
    await expect(mark(-1)).rejects.toThrow();
  });

  it("stores written feedback", async () => {
    const { id } = await submitLink(student);
    await mentor.submissions.addOverallFeedback({
      submissionId: id,
      feedback: "Good structure",
    });
    expect(await submissionsOf(room.assignment.id)).toMatchObject([
      { id, overallFeedback: "Good structure" },
    ]);
  });

  it("is refused for the student and for another student's mentor", async () => {
    const { id } = await submitLink(student);
    const marks = [{ category: "STYLING", score: 10 }];
    await expectDenied(student.points.addPoints({ submissionId: id, marks }));
    await expectDenied(
      (await as(room.otherMentor)).points.addPoints({
        submissionId: id,
        marks,
      }),
    );
    expect(await db.point.count({ where: { submissionId: id } })).toBe(0);
  });

  it("lets a reviewer delete a submission so the student can submit again", async () => {
    const { id } = await submitLink(student);
    await mentor.submissions.deleteSubmission({ submissionId: id });
    expect(await submissionsOf(room.assignment.id)).toHaveLength(0);
    await submitLink(student);
    expect(await submissionsOf(room.assignment.id)).toHaveLength(1);
  });
});

describe("a student sees a mark", () => {
  let submissionId: string;

  beforeEach(async () => {
    ({ id: submissionId } = await submitLink(student));
  });

  const mark = (score: number | null) =>
    mentor.points.addPoints({
      submissionId,
      marks: [{ category: "OTHER", score }],
    });

  const expectSeen = async (score: number | null) => {
    const graded = score !== null;
    const work = { submissions: [{ points: graded ? [{ score }] : [] }] };
    expect(await student.assignments.getAssignmentsPageData()).toMatchObject({
      assignments: [{ classes: [{ attachments: [work] }] }],
    });
    expect(
      await student.assignments.getAssignmentDetailData({
        assignmentId: room.assignment.id,
      }),
    ).toMatchObject({ assignment: work });
    expect(await student.dashboard.getStudentDashboardData()).toMatchObject({
      courses: [{ assignmentsSubmitted: 1, totalPoints: score ?? 0 }],
    });
    expect(
      await student.statistics.studentBarchartData({
        courseId: room.course.id,
      }),
    ).toMatchObject({
      evaluated: graded ? 1 : 0,
      unreviewed: graded ? 0 : 1,
      totalPoints: score ?? 0,
    });
  };

  it("as it is after each change, and as ungraded once it is removed", async () => {
    await expectSeen(null);
    for (const score of [8, 5, 0, null, 6]) {
      await mark(score);
      await expectSeen(score);
    }
  });

  it("no longer when the submission is deleted", async () => {
    await mark(8);
    await mentor.submissions.deleteSubmission({ submissionId });
    expect(await student.dashboard.getStudentDashboardData()).toMatchObject({
      courses: [{ assignmentsSubmitted: 0, totalPoints: 0 }],
    });
    expect(
      await student.statistics.studentBarchartData({
        courseId: room.course.id,
      }),
    ).toMatchObject({ evaluated: 0, unsubmitted: 1, totalPoints: 0 });
  });
});

describe("totals", () => {
  /**
   * Two assignments in one course. `student` has both graded (12 and 5) and
   * `classmate` has one submission that is not graded yet.
   */
  beforeEach(async () => {
    const second = await createAssignment(room.cls);
    await createSubmission(room.enrollment, room.assignment, {
      RESPOSIVENESS: 7,
      STYLING: 5,
    });
    await createSubmission(room.enrollment, second, { STYLING: 5 });
    await createSubmission(room.classmateEnrollment, room.assignment);
  });

  it("on the student dashboard", async () => {
    const { courses } = await student.dashboard.getStudentDashboardData();
    expect(courses).toMatchObject([
      {
        courseId: room.course.id,
        mentorUsername: room.mentor.username,
        totalAssignments: 2,
        assignmentsSubmitted: 2,
        totalPoints: 17,
      },
    ]);
  });

  it("on the mentor dashboard", async () => {
    const { courses } = await mentor.dashboard.getMentorDashboardData();
    expect(courses).toMatchObject([
      {
        courseId: room.course.id,
        menteeCount: 1,
        totalSubmissions: 2,
        evaluatedAssignments: 2,
      },
    ]);
  });

  it("on the mentor dashboard, without unfinished work", async () => {
    const workspace = await createAssignment(room.cls, {
      submissionMode: "WORKSPACE",
    });
    await student.submissions.startWorkspace({ assignmentId: workspace.id });
    const { courses } = await mentor.dashboard.getMentorDashboardData();
    expect(courses).toMatchObject([{ totalSubmissions: 2 }]);
  });

  it("on the mentor dashboard, with a mark of zero", async () => {
    const third = await createAssignment(room.cls);
    await createSubmission(room.enrollment, third, { STYLING: 0 });
    const { courses } = await mentor.dashboard.getMentorDashboardData();
    expect(courses).toMatchObject([{ evaluatedAssignments: 3 }]);
  });

  it("on the instructor dashboard", async () => {
    await createClass(room.course);
    const dashboard = await instructor.dashboard.getInstructorDashboardData();
    expect(dashboard).toMatchObject({
      totalCourses: 1,
      courses: [{ courseId: room.course.id, classCount: 2, studentCount: 2 }],
    });
  });

  it("of the classes that were held, for staff only", async () => {
    const { course } = room;
    const count = (api: Api) =>
      api.statistics.countClasses({ courseId: course.id });
    expect(await count(instructor)).toEqual({ count: 1 });
    const [, planned] = await Promise.all([
      createClass(course),
      createClass(course),
    ]);
    await db.class.update({
      where: { id: planned.id },
      data: { startTime: new Date(Date.now() + 86_400_000) },
    });
    expect(await count(instructor)).toEqual({ count: 2 });
    expect(await count(mentor)).toEqual({ count: 2 });
    await expectDenied(count(student));
    await expectDenied(count(await as((await createClassroom()).instructor)));
  });

  it("in the submission breakdown", async () => {
    const courseId = room.course.id;
    expect(await instructor.statistics.getPiechartData({ courseId })).toEqual([
      2, 1, 1,
    ]);
    expect(await mentor.statistics.getPiechartData({ courseId })).toEqual([
      2, 0, 0,
    ]);
  });

  it("in the assignment chart, for students only", async () => {
    const [first] = await instructor.statistics.getBarchartData({
      courseId: room.course.id,
    });
    expect(first).toMatchObject({ submissions: 2, notSubmitted: 0 });
  });

  it("in the attendance chart, for students only", async () => {
    const [first] = await instructor.statistics.getLinechartData({
      courseId: room.course.id,
      menteesCount: 2,
    });
    expect(first).toMatchObject({ attendees: 0, absentees: 2 });
  });

  it("in the student's own statistics", async () => {
    expect(
      await student.statistics.studentBarchartData({
        courseId: room.course.id,
      }),
    ).toMatchObject({
      evaluated: 2,
      unreviewed: 0,
      unsubmitted: 0,
      totalPoints: 17,
    });
  });

  describe("on the leaderboard", () => {
    const rank = (
      rows: {
        totalPoints: number;
        enrolledUser: { user: { username: string } };
      }[],
    ) => {
      const totals = new Map<string, number>();
      for (const { totalPoints, enrolledUser } of rows) {
        const { username } = enrolledUser.user;
        totals.set(username, (totals.get(username) ?? 0) + totalPoints);
      }
      const order = rows.map(({ totalPoints }) => totalPoints);
      expect(order).toEqual([...order].sort((a, b) => b - a));
      return totals;
    };

    it("of the course, for its instructor", async () => {
      const { submissions } =
        await instructor.leaderboard.getTutorLeaderboardData({
          course: room.course.id,
        });
      const totals = rank(submissions);
      expect(totals.get(room.student.username)).toBe(17);
      expect(totals.get(room.classmate.username) ?? 0).toBe(0);
    });

    it("of the mentor's group, for a student", async () => {
      const { submissions } = await student.leaderboard.getLeaderboardData();
      const totals = rank(submissions);
      expect(totals.get(room.student.username)).toBe(17);
      expect(totals.has(room.classmate.username)).toBe(false);
    });
  });

  it("in the course report", async () => {
    const report = await instructor.report.generateReport({
      courseId: room.course.id,
    });
    const row = (username: string) =>
      report.find((entry) => entry.username === username);
    expect(row(room.student.username)).toMatchObject({
      submissionLength: 2,
      submissionEvaluatedLength: 2,
      score: 17,
    });
    expect(row(room.classmate.username)).toMatchObject({
      submissionLength: 1,
      submissionEvaluatedLength: 0,
      score: 0,
    });
  });

  it("count the best graded attempt of a resubmitted assignment", async () => {
    const courseId = room.course.id;
    await createSubmission(room.enrollment, room.assignment, { STYLING: 9 });
    await createSubmission(room.enrollment, room.assignment);

    const dashboard = await student.dashboard.getStudentDashboardData();
    expect(dashboard.courses).toMatchObject([
      { assignmentsSubmitted: 2, totalPoints: 17 },
    ]);
    const ranking = await mentor.leaderboard.getCourseRanking({ courseId });
    expect(ranking.items).toMatchObject([
      { username: room.student.username, totalPoints: 17 },
    ]);
    const report = await instructor.report.generateReport({ courseId });
    expect(
      report.find(({ username }) => username === room.student.username),
    ).toMatchObject({ submissionLength: 4, score: 17 });
  });

  it("in the report of a course without classes", async () => {
    const empty = await createCourse(room.instructor);
    await enroll(room.student, empty, room.mentor);
    const [row] = await instructor.report.generateReport({
      courseId: empty.id,
    });
    expect(Number(row?.attendance)).toBe(0);
  });
});
