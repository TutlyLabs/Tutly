import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { StaffWorkOverview, StaffWorkRow } from "../../schemas/staff-work";
import { numbersOf } from "../class-numbers";
import { toMarkByCourse } from "../marking";
import { staffCourses } from "../staff-courses/read";
import { readTestNames } from "../test-names";

type Viewer = Pick<SessionUser, "id" | "username" | "role" | "organizationId">;

/** Enrolments `e` of students the viewer looks after. */
export const studentsOf = ({ role, username }: Viewer) => Prisma.sql`
  exists (
    select 1 from "User" u where u.username = e.username and u.role = 'STUDENT'
  ) ${
    role === "MENTOR"
      ? Prisma.sql`and e."mentorUsername" = ${username}`
      : Prisma.empty
  }`;

/** Some assignments only have a class, so its course counts too. */
const COURSE = Prisma.sql`coalesce(a."courseId", k."courseId")`;

interface WorkRow extends Omit<StaffWorkRow, "classNumber" | "tests"> {
  classId: string | null;
  testCases: number;
  testNames: unknown;
}

/** The viewer's access to the courses is checked before. */
export async function staffWorkOf(
  db: Db,
  viewer: Viewer,
  courseIds: string[],
): Promise<StaffWorkRow[]> {
  if (courseIds.length === 0) return [];
  const [rows, numbers] = await Promise.all([
    db.$queryRaw<WorkRow[]>`
      select a.id, a.title, ${COURSE} as "courseId", a."classId", a."testNames",
        a."submissionMode" as mode,
        (
          select count(*) from "AssignmentTestCase" t
          where t."assignmentId" = a.id and t.visibility = 'VISIBLE'
        )::int as "testCases",
        (
          coalesce(trim(a.details), '') <> ''
          or coalesce(a."detailsJson"::text ~ '"(text|src)"', false)
        ) as "hasText",
        (
          select count(distinct e.username) from submission s
          join "EnrolledUsers" e on e.id = s."enrolledUserId"
          where s."attachmentId" = a.id and s.status = 'SUBMITTED'
            and ${studentsOf(viewer)}
        )::int as "handedIn"
      from "Attachment" a left join "Class" k on k.id = a."classId"
      where a."attachmentType" = 'ASSIGNMENT'
        and ${COURSE} = any(${courseIds}::text[])
      order by coalesce(k."startTime", k."createdAt") desc nulls last,
        a."createdAt" desc, a.id`,
    Promise.all(courseIds.map((id) => numbersOf(db, id))),
  ]);
  const numberOf = new Map(numbers.flatMap((map) => [...map]));
  return rows.map(({ classId, testCases, testNames, ...row }) => ({
    ...row,
    classNumber: (classId ? numberOf.get(classId) : null) ?? null,
    tests: testCases + readTestNames(testNames).tests.length,
  }));
}

/** Per course: its assignments, and who has never handed in anything. */
const countsOf = (db: Db, viewer: Viewer, courseIds: string[]) =>
  db.$queryRaw<{ id: string; assignments: number; withoutWork: number }[]>`
    select c.id,
      (
        select count(*) from "Attachment" a
        left join "Class" k on k.id = a."classId"
        where a."attachmentType" = 'ASSIGNMENT' and ${COURSE} = c.id
      )::int as assignments,
      (
        select count(distinct e.username) from "EnrolledUsers" e
        where e."courseId" = c.id and ${studentsOf(viewer)} and not exists (
          select 1 from submission s
          where s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
        )
      )::int as "withoutWork"
    from "Course" c where c.id = any(${courseIds}::text[])`;

export async function staffWorkOverview(
  db: Db,
  viewer: Viewer,
  now = new Date(),
): Promise<StaffWorkOverview> {
  const courses = await staffCourses(db, viewer, now);
  const ids = courses.map(({ id }) => id);
  const running = courses.filter(({ isOver }) => !isOver).map(({ id }) => id);
  const [work, counts, toMark] = await Promise.all([
    staffWorkOf(db, viewer, running),
    countsOf(db, viewer, ids),
    toMarkByCourse(db, viewer, now),
  ]);
  const countOf = new Map(counts.map(({ id, ...count }) => [id, count]));
  return {
    courses: courses.map(({ id, title, isOver, students, ownStudents }) => ({
      id,
      title,
      isOver,
      students: ownStudents ?? students,
      assignments: countOf.get(id)?.assignments ?? 0,
      toMark: toMark.get(id) ?? 0,
      withoutWork: countOf.get(id)?.withoutWork ?? 0,
    })),
    work,
  };
}
