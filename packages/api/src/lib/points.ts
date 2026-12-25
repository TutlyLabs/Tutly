import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

/**
 * Which graded attempt counts when a student submits an assignment more than
 * once. For the latest instead of the best, use `"submissionDate" desc`.
 */
const COUNTED_ATTEMPT_FIRST = Prisma.sql`score desc, "submissionDate" desc`;

/**
 * The one definition of which submissions earn points. Every total reads
 * `counted`, so a rule changed there changes everywhere.
 *
 * - `attempts`: submitted work matching `where`, one row per submission.
 * - `counted`: the attempt whose points count, one row per student and
 *   assignment. Assignments without a graded attempt are left out.
 *
 * `where` can use e (enrolment), u (student), s (submission), a (assignment).
 */
export function pointsCtes(where: Prisma.Sql) {
  return Prisma.sql`
    attempts as (
      select s.id, s."attachmentId", s."submissionDate",
        e.username, e."courseId", e."mentorUsername",
        count(p.id)::int as marks,
        coalesce(sum(p.score), 0)::int as score,
        min(p."createdAt") as "gradedAt"
      from "EnrolledUsers" e
      join "User" u on u.username = e.username
      join submission s on s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
      join "Attachment" a
        on a.id = s."attachmentId" and a."attachmentType" = 'ASSIGNMENT'
      left join "Class" k on k.id = a."classId"
      left join "Point" p on p."submissionId" = s.id
      where e."courseId" in (a."courseId", k."courseId") and ${where}
      group by s.id, e.id
    ),
    counted as (
      select distinct on (username, "attachmentId") *
      from attempts where marks > 0
      order by username, "attachmentId", ${COUNTED_ATTEMPT_FIRST}, id
    )`;
}

export interface WorkTotals {
  /** Every submitted attempt. */
  submissions: number;
  /** Assignments with at least one attempt, per student. */
  assignments: number;
  /** Assignments with at least one graded attempt, per student. */
  evaluatedAssignments: number;
  points: number;
}

const NO_WORK: WorkTotals = {
  submissions: 0,
  assignments: 0,
  evaluatedAssignments: 0,
  points: 0,
};

/**
 * Totals from `attempts` and `counted`, per course. Grouping per assignment
 * first lets the database hash instead of sorting for a distinct count.
 */
const workTotals = Prisma.sql`
  select work."courseId", work.submissions, work.assignments,
    coalesce(earned."evaluatedAssignments", 0)::int as "evaluatedAssignments",
    coalesce(earned.points, 0)::int as points
  from (
    select "courseId", sum(tries)::int as submissions, count(*)::int as assignments
    from (
      select "courseId", username, "attachmentId", count(*) as tries
      from attempts group by "courseId", username, "attachmentId"
    ) per_assignment
    group by "courseId"
  ) work
  left join (
    select "courseId", count(*) as "evaluatedAssignments", sum(score) as points
    from counted group by "courseId"
  ) earned using ("courseId")`;

/** Work matching `where` per course. */
export async function getWorkByCourse(db: Db, where: Prisma.Sql) {
  const rows = await db.$queryRaw<Array<WorkTotals & { courseId: string }>>`
    with ${pointsCtes(where)} ${workTotals}`;
  const byCourse = new Map(rows.map((row) => [row.courseId, row]));
  return (courseId: string | undefined): WorkTotals =>
    (courseId && byCourse.get(courseId)) || NO_WORK;
}

/** All work matching `where`, added up. */
export async function getWorkTotals(
  db: Db,
  where: Prisma.Sql,
): Promise<WorkTotals> {
  const [row] = await db.$queryRaw<Array<WorkTotals>>`
    with ${pointsCtes(where)}, totals as (${workTotals})
    select coalesce(sum(submissions), 0)::int as submissions,
      coalesce(sum(assignments), 0)::int as assignments,
      coalesce(sum("evaluatedAssignments"), 0)::int as "evaluatedAssignments",
      coalesce(sum(points), 0)::int as points
    from totals`;
  return row ?? NO_WORK;
}

/** Students who submitted and students evaluated, per assignment. */
export async function getWorkByAssignment(db: Db, where: Prisma.Sql) {
  const rows = await db.$queryRaw<
    Array<{ attachmentId: string; submitted: number; evaluated: number }>
  >`
    with ${pointsCtes(where)}
    select "attachmentId", count(distinct username)::int as submitted,
      count(distinct username) filter (where marks > 0)::int as evaluated
    from attempts group by "attachmentId"`;
  return new Map(rows.map((row) => [row.attachmentId, row]));
}

/** The points one student's assignments count for, by assignment. */
export async function getPointsByAssignment(db: Db, username: string) {
  const rows = await db.$queryRaw<
    Array<{ attachmentId: string; score: number }>
  >`
    with ${pointsCtes(Prisma.sql`e.username = ${username}`)}
    select "attachmentId", score from counted`;
  return new Map(rows.map((row) => [row.attachmentId, row.score]));
}

/** An assignment belongs to a course directly or through its class. */
export const assignmentsOf = (courseIds: Array<string>) =>
  ({
    attachmentType: "ASSIGNMENT",
    OR: [
      { courseId: { in: courseIds } },
      { class: { courseId: { in: courseIds } } },
    ],
  }) satisfies Prisma.AttachmentWhereInput;
