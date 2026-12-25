import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

/**
 * The one definition of which submissions earn points. Every total reads
 * `counted`, so a rule changed there changes everywhere.
 *
 * - `attempts`: submitted work matching `where`, one row per submission.
 * - `counted`: the attempts whose points count.
 *
 * `where` can use e (enrolment), u (student), s (submission), a (assignment).
 */
export function pointsCtes(where: Prisma.Sql) {
  return Prisma.sql`
    attempts as (
      select s.id, s."attachmentId", s."submissionDate",
        e.username, e."courseId", e."mentorUsername",
        a."courseId" as "assignmentCourseId",
        count(p.id)::int as marks,
        coalesce(sum(p.score), 0)::int as score,
        min(p."createdAt") as "gradedAt"
      from "EnrolledUsers" e
      join "User" u on u.username = e.username
      join submission s on s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
      join "Attachment" a on a.id = s."attachmentId"
      left join "Point" p on p."submissionId" = s.id
      where ${where}
      group by s.id, e.id, a.id
    ),
    counted as (
      select * from attempts where marks > 0
    )`;
}

export interface WorkTotals {
  submissions: number;
  evaluated: number;
  points: number;
}

const NO_WORK: WorkTotals = { submissions: 0, evaluated: 0, points: 0 };

/** One student's work per course, keyed by the assignment's course. */
export async function getStudentTotals(db: Db, username: string) {
  const rows = await db.$queryRaw<Array<WorkTotals & { courseId: string }>>`
    with ${pointsCtes(Prisma.sql`e.username = ${username} and a."attachmentType" = 'ASSIGNMENT' and a."courseId" is not null`)},
    work as (
      select "assignmentCourseId" as "courseId", count(*)::int as submissions,
        (count(*) filter (where marks > 0))::int as evaluated
      from attempts group by 1
    ), earned as (
      select "assignmentCourseId" as "courseId", sum(score)::int as points
      from counted group by 1
    )
    select work.*, coalesce(earned.points, 0)::int as points
    from work left join earned using ("courseId")`;
  const byCourse = new Map(rows.map((row) => [row.courseId, row]));
  return (courseId: string | undefined): WorkTotals =>
    (courseId && byCourse.get(courseId)) || NO_WORK;
}

/** All work matching `where`, added up. */
export async function getWorkTotals(db: Db, where: Prisma.Sql) {
  const [row] = await db.$queryRaw<Array<WorkTotals>>`
    with ${pointsCtes(where)}
    select count(*)::int as submissions,
      (count(*) filter (where marks > 0))::int as evaluated,
      (select coalesce(sum(score), 0)::int from counted) as points
    from attempts`;
  return row ?? NO_WORK;
}

/** Submitted and evaluated work per assignment. */
export async function getWorkByAssignment(db: Db, where: Prisma.Sql) {
  const rows = await db.$queryRaw<
    Array<{ attachmentId: string; submissions: number; evaluated: number }>
  >`
    with ${pointsCtes(where)}
    select "attachmentId", count(*)::int as submissions,
      (count(*) filter (where marks > 0))::int as evaluated
    from attempts group by "attachmentId"`;
  return new Map(rows.map((row) => [row.attachmentId, row]));
}
