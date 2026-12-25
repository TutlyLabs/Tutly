import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { PaginationInput } from "../schemas/common";
import { toPage } from "../schemas/common";
import { pointsCtes } from "./points";

export type ReportData = {
  username: string;
  name: string | null;
  submissionLength: number;
  assignmentLength: number;
  score: number;
  submissionEvaluatedLength: number;
  attendance: string;
  mentorUsername: string | null;
};

export const REPORT_SORT_COLUMNS = {
  username: Prisma.sql`username`,
  name: Prisma.sql`name`,
  submissionLength: Prisma.sql`"submissionLength"`,
  assignmentLength: Prisma.sql`"assignmentLength"`,
  score: Prisma.sql`score`,
  submissionEvaluatedLength: Prisma.sql`"submissionEvaluatedLength"`,
  attendance: Prisma.sql`attended`,
  mentorUsername: Prisma.sql`"mentorUsername"`,
} as const;

type ReportRow = Omit<ReportData, "attendance"> & { attended: number };

/** Who the report is for. Decides which students are in it. */
export type ReportViewer = Pick<
  SessionUser,
  "id" | "username" | "role" | "organizationId"
>;

/**
 * The report as a `report` CTE with one row per student, or null when there is
 * nothing to report on. `courseId` may be "all" for every course of the viewer.
 * Access to a single course is checked by the caller.
 */
async function getReportScope(db: Db, viewer: ReportViewer, courseId: string) {
  let courseIds = [courseId];
  if (courseId === "all") {
    const enrolledCourses = await db.enrolledUsers.findMany({
      where: { username: viewer.username, courseId: { not: null } },
      select: { courseId: true },
    });
    courseIds = [
      ...new Set(
        enrolledCourses.flatMap((enrolled) => enrolled.courseId ?? []),
      ),
    ];
  }
  if (courseIds.length === 0) return null;

  const courses = Prisma.join(courseIds);
  const students = Prisma.join(
    [
      Prisma.sql`u.role = 'STUDENT'`,
      Prisma.sql`e."courseId" in (${courses})`,
      viewer.organizationId
        ? Prisma.sql`u."organizationId" = ${viewer.organizationId}`
        : Prisma.sql`u.id = ${viewer.id}`,
      ...(viewer.role === "MENTOR"
        ? [Prisma.sql`e."mentorUsername" = ${viewer.username}`]
        : []),
    ],
    " and ",
  );

  const ctes = Prisma.sql`
    ${pointsCtes(students)},
    students as (
      select e.username, u.name,
        (array_agg(e."mentorUsername" order by
          e."mentorUsername" is null, e."createdAt", e.id))[1] as "mentorUsername"
      from "EnrolledUsers" e join "User" u on u.username = e.username
      where ${students}
      group by e.username, u.name
    ), work as (
      select username, count(*)::int as submissions,
        count(distinct "attachmentId")::int as assignments,
        (count(*) filter (where marks > 0))::int as evaluated
      from attempts group by username
    ), earned as (
      select username, sum(score)::int as score from counted group by username
    ), presence as (
      select a.username, count(*)::int as attended
      from "Attendance" a join "Class" c on c.id = a."classId"
      where a.attended and c."courseId" in (${courses})
      group by a.username
    ), report as (
      select s.username, s.name, coalesce(s."mentorUsername", '') as "mentorUsername",
        coalesce(w.submissions, 0) as "submissionLength",
        coalesce(w.assignments, 0) as "assignmentLength",
        coalesce(w.evaluated, 0) as "submissionEvaluatedLength",
        coalesce(e.score, 0) as score,
        coalesce(p.attended, 0) as attended
      from students s
      left join work w using (username)
      left join earned e using (username)
      left join presence p using (username)
    )`;

  const totalClasses = await db.class.count({
    where: { courseId: { in: courseIds } },
  });
  const toReportData = (row: ReportRow): ReportData => ({
    username: row.username,
    name: row.name,
    submissionLength: row.submissionLength,
    assignmentLength: row.assignmentLength,
    score: row.score,
    submissionEvaluatedLength: row.submissionEvaluatedLength,
    attendance:
      totalClasses === 0
        ? "0.00"
        : ((row.attended * 100) / totalClasses).toFixed(2),
    mentorUsername: row.mentorUsername,
  });

  return { ctes, toReportData };
}

/** Every row at once, for exports. Safe to call outside a request. */
export async function generateReport(
  db: Db,
  viewer: ReportViewer,
  courseId: string,
): Promise<Array<ReportData>> {
  const scope = await getReportScope(db, viewer, courseId);
  if (!scope) return [];
  const rows = await db.$queryRaw<Array<ReportRow>>`
    with ${scope.ctes}
    select * from report
    order by "mentorUsername", score desc, name, username`;
  return rows.map(scope.toReportData);
}

export interface ReportPageInput extends PaginationInput {
  courseId: string;
  mentorUsername?: string;
  sort: keyof typeof REPORT_SORT_COLUMNS;
  direction: "asc" | "desc";
}

export async function getReportPage(
  db: Db,
  viewer: ReportViewer,
  input: ReportPageInput,
) {
  const scope = await getReportScope(db, viewer, input.courseId);
  if (!scope) return { ...toPage<ReportData>([], 0, input), mentors: [] };

  const { mentorUsername } = input;
  const [rows, mentors] = await Promise.all([
    db.$queryRaw<Array<ReportRow>>`
          with ${scope.ctes}
          select * from report
          ${
            mentorUsername === undefined
              ? Prisma.empty
              : Prisma.sql`where "mentorUsername" = ${mentorUsername}`
          }
          order by ${REPORT_SORT_COLUMNS[input.sort]} ${
            input.direction === "asc" ? Prisma.sql`asc` : Prisma.sql`desc`
          }, username
          limit ${input.limit} offset ${(input.page - 1) * input.limit}`,
    db.$queryRaw<Array<{ mentorUsername: string; students: number }>>`
          with ${scope.ctes}
          select coalesce("mentorUsername", '') as "mentorUsername",
            count(*)::int as students
          from students group by 1 order by 1`,
  ]);
  const total = mentors
    .filter(
      (row) =>
        mentorUsername === undefined || row.mentorUsername === mentorUsername,
    )
    .reduce((sum, row) => sum + row.students, 0);
  return {
    ...toPage(rows.map(scope.toReportData), total, input),
    mentors: mentors.map((row) => row.mentorUsername),
  };
}
