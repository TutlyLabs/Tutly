import { TRPCError } from "@trpc/server";

import type { TRPCContext } from "../trpc";
import { canManageCourse } from "./authorization";

type UserLike = NonNullable<NonNullable<TRPCContext["session"]>["user"]>;

const courseAccessSelect = {
  id: true,
  createdById: true,
  createdBy: { select: { organizationId: true } },
  courseAdmins: { select: { id: true } },
} as const;

export const assignmentAccessInclude = {
  course: { select: courseAccessSelect },
  class: { select: { course: { select: courseAccessSelect } } },
} as const;

export const submissionAccessInclude = {
  enrolledUser: true,
  assignment: { include: assignmentAccessInclude },
} as const;

type CourseForAccess = Parameters<typeof canManageCourse>[1];

interface AssignmentForAccess {
  course: CourseForAccess | null;
  class: { course: CourseForAccess | null } | null;
}

/** Some assignments hang off a class only, so the class's course counts too. */
function courseOf(assignment: AssignmentForAccess) {
  return assignment.course ?? assignment.class?.course ?? null;
}

export function canManageAssignment(
  user: UserLike,
  assignment: AssignmentForAccess,
) {
  const course = courseOf(assignment);
  return course ? canManageCourse(user, course) : user.role === "SUPER_ADMIN";
}

/**
 * A timed test, or an exercise inside one. Both have rules of their own, in
 * `./papers`, so everything that goes through this file refuses them.
 */
const belongsToTest = (assignment: {
  attachmentType: string;
  partOfId: string | null;
}) => assignment.attachmentType === "TEST" || Boolean(assignment.partOfId);

async function getAssignmentForAccess(ctx: TRPCContext, assignmentId: string) {
  const assignment = await ctx.db.attachment.findUnique({
    where: { id: assignmentId },
    include: assignmentAccessInclude,
  });

  if (!assignment || belongsToTest(assignment)) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Assignment not found" });
  }

  return assignment;
}

export async function requireAssignmentReadAccess(
  ctx: TRPCContext,
  assignmentId: string,
) {
  const user = ctx.session?.user;
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });

  const assignment = await getAssignmentForAccess(ctx, assignmentId);
  if (canManageAssignment(user, assignment)) return assignment;

  const courseId = courseOf(assignment)?.id;
  if (!courseId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "No assignment access" });
  }

  if (user.role === "MENTOR") {
    const menteeCount = await ctx.db.enrolledUsers.count({
      where: {
        courseId,
        mentorUsername: user.username,
      },
    });
    if (menteeCount > 0) return assignment;
  }

  const enrollment = await ctx.db.enrolledUsers.findFirst({
    where: {
      courseId,
      username: user.username,
    },
  });

  if (!enrollment) {
    throw new TRPCError({ code: "FORBIDDEN", message: "No assignment access" });
  }

  return assignment;
}

export async function requireAssignmentManageAccess(
  ctx: TRPCContext,
  assignmentId: string,
) {
  const user = ctx.session?.user;
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });

  const assignment = await getAssignmentForAccess(ctx, assignmentId);
  if (!canManageAssignment(user, assignment)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only instructors can manage this workspace assignment",
    });
  }

  return assignment;
}

export async function getStudentEnrollmentForAssignment(
  ctx: TRPCContext,
  assignmentId: string,
) {
  const user = ctx.session?.user;
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });

  const assignment = await requireAssignmentReadAccess(ctx, assignmentId);
  const courseId = courseOf(assignment)?.id;
  const enrollment = courseId
    ? await ctx.db.enrolledUsers.findFirst({
        where: { username: user.username, courseId },
      })
    : null;

  if (!enrollment) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You are not enrolled in this course",
    });
  }

  return { assignment, enrollment };
}

export async function requireSubmissionReadAccess(
  ctx: TRPCContext,
  submissionId: string,
) {
  const user = ctx.session?.user;
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });

  const submission = await ctx.db.submission.findUnique({
    where: { id: submissionId },
    include: submissionAccessInclude,
  });

  if (!submission || belongsToTest(submission.assignment)) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Submission not found" });
  }

  if (canManageAssignment(user, submission.assignment)) return submission;
  if (submission.enrolledUser.username === user.username) return submission;
  if (submission.enrolledUser.mentorUsername === user.username)
    return submission;

  throw new TRPCError({ code: "FORBIDDEN", message: "No submission access" });
}

export async function requireSubmissionReviewAccess(
  ctx: TRPCContext,
  submissionId: string,
) {
  const submission = await requireSubmissionReadAccess(ctx, submissionId);
  const user = ctx.session?.user;
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });

  if (
    canManageAssignment(user, submission.assignment) ||
    submission.enrolledUser.mentorUsername === user.username
  ) {
    return submission;
  }

  throw new TRPCError({
    code: "FORBIDDEN",
    message: "Only mentors and instructors can review this submission",
  });
}
