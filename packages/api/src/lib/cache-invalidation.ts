import type { Db } from "@tutly/db";
import { getCache, getRedis } from "@tutly/redis";

import type { TRPCContext } from "../trpc";

export const courseTag = (courseId: string) => `course:${courseId}`;

/** Which input field names the record that changed. Dots reach into objects. */
interface ChangedRecord {
  course?: string;
  class?: string;
  assignment?: string;
  submission?: string;
  attendance?: string;
  user?: string;
}

type Change = ChangedRecord | "self" | "organization";

const SUBMISSION: Change = { submission: "submissionId" };

/** Mutations that change something a cached course read shows. */
export const COURSE_CHANGES: Record<string, Change> = {
  "agent.courses.upsert": { course: "courseId" },
  "agent.courses.delete": { course: "courseId" },
  "agent.classes.upsert": { course: "courseId", class: "classId" },
  "agent.classes.delete": { class: "classId" },
  "agent.attendance.import": { class: "classId" },
  "agent.attendance.clear": { class: "classId" },
  "agent.assignments.upsert": {
    course: "courseId",
    class: "classId",
    assignment: "assignmentId",
  },
  "agent.assignments.delete": { assignment: "assignmentId" },

  "attachments.createAttachment": { course: "courseId", class: "classId" },
  "attachments.deleteAttachment": { assignment: "id" },
  "attachments.updateAttachment": {
    course: "courseId",
    class: "classId",
    assignment: "id",
  },
  "attachments.linkAssignmentToClass": {
    course: "courseId",
    class: "classId",
    assignment: "attachmentId",
  },

  "attendances.postAttendance": { class: "classId" },
  "attendances.deleteClassAttendance": { class: "classId" },
  "attendances.updateAttendanceRecord": { attendance: "id" },
  "attendances.deleteAttendanceRecord": { attendance: "id" },

  "classes.createClass": { course: "courseId" },
  "classes.updateClass": { course: "courseId", class: "classId" },
  "classes.deleteClass": { class: "classId" },

  "live.confirmAttendance": { class: "classId" },
  "live.answerCorrection": { class: "classId" },

  "courses.updateCourse": { course: "id" },
  "courses.deleteCourse": { course: "id" },
  "courses.enrollStudentToCourse": { course: "courseId" },
  "courses.unenrollStudentFromCourse": { course: "courseId" },
  "courses.updateMentor": { course: "courseId" },

  "points.addPoints": SUBMISSION,
  "reviews.updateReview": SUBMISSION,
  "submissions.createSubmission": { assignment: "assignmentDetails.id" },
  "submissions.submitExternalLink": { assignment: "assignmentId" },
  "submissions.submitWorkspace": {
    assignment: "assignmentId",
    submission: "submissionId",
  },
  "submissions.deleteSubmission": SUBMISSION,
  "testRuns.runVisible": SUBMISSION,

  "users.updateUserAvatar": "self",
  "users.updateUser": { user: "id" },
  "users.deleteUser": { user: "id" },
  "users.disableUser": { user: "id" },
  "users.bulkUpsert": "organization",
};

type ChangedIds = Partial<Record<keyof ChangedRecord, string>>;

/** Call before deleting: afterwards the course can no longer be looked up. */
export async function findAffectedCourses(
  db: Db,
  ids: ChangedIds,
): Promise<string[]> {
  const course = { select: { courseId: true } } as const;
  const byId = (id: string) => ({ where: { id }, ...course });

  const found = await Promise.all([
    ids.course,
    ids.class && db.class.findUnique(byId(ids.class)).then((r) => r?.courseId),
    ids.assignment &&
      db.attachment.findUnique(byId(ids.assignment)).then((r) => r?.courseId),
    ids.submission &&
      db.submission
        .findUnique({
          where: { id: ids.submission },
          select: { assignment: course, enrolledUser: course },
        })
        .then((r) => [r?.assignment.courseId, r?.enrolledUser.courseId]),
    ids.attendance &&
      db.attendance
        .findUnique({
          where: { id: ids.attendance },
          select: { class: course },
        })
        .then((r) => r?.class.courseId),
    ids.user &&
      db.enrolledUsers
        .findMany({
          where: {
            OR: [{ user: { id: ids.user } }, { mentor: { id: ids.user } }],
          },
          select: { courseId: true },
          distinct: ["courseId"],
        })
        .then((rows) => rows.map((r) => r.courseId)),
  ]);
  return [...new Set(found.flat().filter((id): id is string => Boolean(id)))];
}

export async function invalidateCourses(courseIds: readonly string[]) {
  await getCache().invalidate(courseIds.map(courseTag));
}

/** For writes that do not go through a procedure. */
export async function invalidateCoursesOf(db: Db, ids: ChangedIds) {
  if (!getRedis().enabled) return;
  await invalidateCourses(await findAffectedCourses(db, ids));
}

function readField(input: unknown, path: string): string | undefined {
  const value = path
    .split(".")
    .reduce<unknown>(
      (node, key) =>
        (node as Record<string, unknown> | null | undefined)?.[key],
      input,
    );
  return typeof value === "string" ? value : undefined;
}

async function coursesChangedBy(
  ctx: TRPCContext,
  change: Change,
  input: unknown,
): Promise<string[]> {
  const user = ctx.session?.user;
  if (!user) return [];
  if (change === "self") return findAffectedCourses(ctx.db, { user: user.id });
  if (change === "organization") {
    if (!user.organizationId) return [];
    const courses = await ctx.db.course.findMany({
      where: { createdBy: { organizationId: user.organizationId } },
      select: { id: true },
    });
    return courses.map(({ id }) => id);
  }
  const ids = Object.fromEntries(
    Object.entries(change).map(([record, field]) => [
      record,
      readField(input, field as string),
    ]),
  );
  return findAffectedCourses(ctx.db, ids);
}

/** Runs around every procedure; does nothing unless `path` is listed above. */
export async function invalidateAfter<TResult extends { ok: boolean }>(opts: {
  ctx: TRPCContext;
  path: string;
  getRawInput: () => Promise<unknown>;
  next: () => Promise<TResult>;
}): Promise<TResult> {
  const change = COURSE_CHANGES[opts.path];
  if (!change || !getRedis().enabled) return opts.next();

  const courseIds = await coursesChangedBy(
    opts.ctx,
    change,
    await opts.getRawInput(),
  ).catch(() => []);
  const result = await opts.next();
  if (result.ok) await invalidateCourses(courseIds);
  return result;
}
