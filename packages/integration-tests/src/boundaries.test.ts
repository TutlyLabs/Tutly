import { TRPCError } from "@trpc/server";
import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClass,
  createClassroom,
  createCourse,
  createOrganization,
  createSubmission,
  createUser,
} from "./harness/factories";
import { as, Browser } from "./harness/session";

const PASSWORD = "correct-horse-battery";
const NEW_PASSWORD = "a-brand-new-password";

let room: Classroom;
let instructor: Api;
let mentor: Api;
let student: Api;

beforeAll(async () => {
  room = await createClassroom();
  [instructor, mentor, student] = await Promise.all([
    as(room.instructor),
    as(room.mentor),
    as(room.student),
  ]);
});

/** All that a call gives back, as text. A refusal gives back nothing. */
async function answer(call: Promise<unknown>) {
  const value = await call.catch((error: unknown) => {
    const isRefusal =
      error instanceof TRPCError && error.code !== "INTERNAL_SERVER_ERROR";
    if (!isRefusal) throw error;
    return null;
  });
  return JSON.stringify(value ?? null, (_key, part: unknown) =>
    typeof part === "bigint" ? part.toString() : part,
  );
}

describe("the files of an assignment", () => {
  const TASK = "Only for this course";
  let assignment: { id: string; title: string };

  beforeAll(async () => {
    assignment = await createAssignment(room.cls, {
      submissionMode: "SANDBOX",
      details: TASK,
    });
    await instructor.attachments.updateAttachmentSandboxTemplate({
      id: assignment.id,
      sandboxTemplate: {
        template: "react",
        files: {
          "/App.js": "STARTER",
          "/solution/App.js": "SOLUTION",
          "/__hidden__/app.test.js": "HIDDEN_TEST",
        },
      },
    });
    await db.attachment.update({
      where: { id: assignment.id },
      data: { hiddenTestFiles: { "/app.test.js": "EARLIER_HIDDEN_TEST" } },
    });
  });

  const template = async (api: Api) => {
    const details = await api.assignments.getAssignmentDetailsForSubmission({
      id: assignment.id,
    });
    const encoded = details.assignment.sandboxTemplate ?? "";
    return Buffer.from(encoded, "base64").toString();
  };

  it.each([
    ["solution", "SOLUTION"],
    ["hidden tests", "HIDDEN_TEST"],
  ])("include the %s for staff only", async (_label, content) => {
    expect(await template(instructor)).toContain(content);
    const files = await template(student);
    expect(files).toContain("STARTER");
    expect(files).not.toContain(content);
  });

  it.each<[string, () => Promise<unknown>]>([
    [
      "the assignment page",
      () =>
        student.assignments.getAssignmentDetailData({
          assignmentId: assignment.id,
        }),
    ],
    [
      "the list of assignments",
      () => student.assignments.getAssignmentsPageData(),
    ],
    [
      "the assignments of a course",
      () =>
        student.attachments.getCourseAssignments({ courseId: room.course.id }),
    ],
    [
      "the class page",
      () => student.classes.getClassDetails({ id: room.cls.id }),
    ],
  ])("show a student no hidden tests on %s", async (_label, call) => {
    const seen = await answer(call());
    expect(seen).toContain(assignment.title);
    expect(seen).not.toContain("HIDDEN_TEST");
  });

  it.each<[string, () => Promise<TestUser>]>([
    ["who is not enrolled", () => Promise.resolve(room.outsider)],
    [
      "of another organisation",
      async () => createUser(await createOrganization()),
    ],
  ])("are closed to a student %s", async (_label, someone) => {
    const open = async (api: Api) =>
      answer(
        api.sandbox.getSandboxPageData({
          assignmentId: assignment.id,
          submissionId: null,
        }),
      );
    expect(await open(student)).toContain(TASK);
    expect(await open(await as(await someone()))).not.toContain(TASK);
  });
});

describe("the work of a classmate", () => {
  it("is not in the ranking data a student can load", async () => {
    const theirs = await createSubmission(
      room.classmateEnrollment,
      room.assignment,
      { STYLING: 5 },
    );
    const ranking = (api: Api) =>
      answer(
        api.leaderboard.getTutorLeaderboardData({ course: room.course.id }),
      );
    expect(await ranking(instructor)).toContain(theirs.id);
    expect(await ranking(student)).not.toContain(theirs.id);
  });
});

describe("one-time passwords", () => {
  let spare: TestUser;

  beforeAll(async () => {
    spare = await createUser(room.organization);
    await createSubmission(room.enrollment, room.assignment);
  });

  it.each<[string, () => Promise<unknown>]>([
    ["a student's courses", () => student.courses.getEnrolledCourses()],
    [
      "the mentors of a course",
      () => student.statistics.getAllMentors({ courseId: room.course.id }),
    ],
    [
      "a mentor's students",
      () => mentor.courses.getMentorStudents({ courseId: room.course.id }),
    ],
    [
      "a mentor's statistics",
      () => mentor.statistics.getAllMentees({ courseId: room.course.id }),
    ],
    [
      "a mentor's dashboard",
      () => mentor.assignments.getAssignmentsDashboardData(),
    ],
    [
      "the work a mentor evaluates",
      () =>
        mentor.assignments.getAssignmentEvaluateData({
          assignmentId: room.assignment.id,
        }),
    ],
    [
      "the answer to updating an account",
      () =>
        instructor.users.updateUser({
          id: spare.id,
          name: "Changed",
          username: spare.username,
          email: spare.email!,
          role: "STUDENT",
        }),
    ],
    [
      "the answer to disabling an account",
      () => instructor.users.disableUser({ id: spare.id }),
    ],
  ])("are not part of %s", async (_label, call) => {
    const people = await db.user.findMany({
      where: { organizationId: room.organization.id },
      select: { oneTimePassword: true },
    });
    const seen = await answer(call());
    expect(seen).not.toContain("oneTimePassword");
    for (const { oneTimePassword } of people) {
      expect(seen).not.toContain(`"${oneTimePassword}"`);
    }
  });
});

describe("handing in work", () => {
  const submit = (assignmentId: string, maxSubmissions = 1) =>
    student.submissions.submitExternalLink({
      assignmentId,
      courseId: room.course.id,
      maxSubmissions,
      externalLink: "https://example.test/my-work",
    });
  const stored = (attachmentId: string) =>
    db.submission.count({ where: { attachmentId } });

  it("follows the limit of the assignment itself", async () => {
    const { id } = await createAssignment(room.cls, { maxSubmissions: 1 });
    await submit(id);
    await expect(submit(id, 99)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await stored(id)).toBe(1);
  });

  it.each<[string, () => Promise<TestUser>]>([
    ["a course the student is not in", () => Promise.resolve(room.instructor)],
    [
      "another organisation",
      async () =>
        createUser(await createOrganization(), { role: "INSTRUCTOR" }),
    ],
  ])("is refused for an assignment of %s", async (_label, owner) => {
    const course = await createCourse(await owner());
    const { id } = await createAssignment(await createClass(course));
    await expectDenied(submit(id));
    expect(await stored(id)).toBe(0);
  });
});

describe("the account of an administrator", () => {
  const storedUser = (id: string) =>
    db.user.findUnique({ where: { id }, include: { accounts: true } });

  it.each<
    [string, "ADMIN" | "SUPER_ADMIN", (user: TestUser) => Promise<unknown>]
  >([
    [
      "the password of a super admin",
      "SUPER_ADMIN",
      (user) =>
        instructor.users.instructor_resetPassword({
          email: user.email!,
          newPassword: NEW_PASSWORD,
        }),
    ],
    [
      "the role of an admin",
      "ADMIN",
      (user) =>
        instructor.users.updateUser({
          id: user.id,
          name: user.name,
          username: user.username,
          email: user.email!,
          role: "STUDENT",
        }),
    ],
    [
      "an admin through an import",
      "ADMIN",
      (user) =>
        instructor.users.bulkUpsert([
          {
            name: user.name,
            username: user.username,
            email: user.email!,
            role: "STUDENT",
            password: NEW_PASSWORD,
          },
        ]),
    ],
  ])("instructors cannot change %s", async (_label, role, change) => {
    const user = await createUser(room.organization, {
      role,
      password: PASSWORD,
    });
    const before = await storedUser(user.id);
    await expectDenied(change(user));
    expect(await storedUser(user.id)).toEqual(before);
  });
});

describe("a new password", () => {
  it.each<[string, (user: TestUser) => Promise<unknown>]>([
    [
      "the person changes it",
      async (user) =>
        (await as(user)).users.changePassword({
          oldPassword: PASSWORD,
          password: NEW_PASSWORD,
          confirmPassword: NEW_PASSWORD,
        }),
    ],
    [
      "staff set it",
      (user) =>
        instructor.users.instructor_resetPassword({
          email: user.email!,
          newPassword: NEW_PASSWORD,
        }),
    ],
  ])("signs out other browsers when %s", async (_label, change) => {
    const user = await createUser(room.organization, { password: PASSWORD });
    const browser = new Browser();
    await browser.signIn(user.username, PASSWORD);
    expect(await browser.api.users.getUserProfile.query()).toBeTruthy();

    await change(user);
    await expect(
      browser.api.users.getUserProfile.query(),
    ).rejects.toMatchObject({ data: { code: "UNAUTHORIZED" } });
  });
});

describe("enrolling students", () => {
  it("is refused in a course of another organisation, also for one's own", async () => {
    const elsewhere = await createOrganization();
    const theirStaff = await createUser(elsewhere, { role: "INSTRUCTOR" });
    const theirStudent = await createUser(elsewhere);
    const target = {
      courseId: room.course.id,
      username: theirStudent.username,
    };
    await expectDenied(
      (await as(theirStaff)).courses.enrollStudentToCourse(target),
    );
    expect(await db.enrolledUsers.count({ where: target })).toBe(0);
  });
});
