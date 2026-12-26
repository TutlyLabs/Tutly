import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { ReportStudent } from "../../schemas/reports";
import { attendanceHistory } from "../attendance-history";
import { averageMark, FORM_MAX } from "../student-work";

export interface ReportScope {
  courseId: string;
  /** Limits the report to the students of one mentor. */
  mentorUsername?: string;
  /** Limits it to one section of the course. */
  section?: string;
  /** Limits it to one student. */
  username?: string;
}

/** The condition for a row `e` of `EnrolledUsers`. */
export const enrolledIn = ({
  courseId,
  mentorUsername,
  section,
  username,
}: ReportScope) =>
  Prisma.join(
    [
      Prisma.sql`e."courseId" = ${courseId}`,
      ...(mentorUsername
        ? [Prisma.sql`e."mentorUsername" = ${mentorUsername}`]
        : []),
      ...(section ? [Prisma.sql`e.section = ${section}`] : []),
      ...(username ? [Prisma.sql`e.username = ${username}`] : []),
    ],
    " and ",
  );

/** What one student did for one assignment. */
interface WorkRow {
  username: string;
  assignmentId: string;
  handedInAt: Date;
  /** Of the best marked attempt, `null` without a mark. */
  score: number | null;
  /** `null` when a part of the mark has no known limit. */
  maxScore: number | null;
  /** In the latest run, `null` without one. */
  allTestsPassed: boolean | null;
}

const LIMIT = Prisma.sql`case
  when p."maxScore" > 0 then p."maxScore"
  when p.category <> 'TESTS' and p.score <= ${FORM_MAX} then ${FORM_MAX}
end`;

/** With the rules of `student-work.ts`, for everybody at once. */
const handedInWork = (db: Db, scope: ReportScope) =>
  db.$queryRaw<WorkRow[]>`
    with tries as (
      select s.id, s."attachmentId", e.username, s."submissionDate",
        sum(p.score)::float as score,
        case when count(p.id) = count(${LIMIT}) then sum(${LIMIT})::float end
          as "maxScore"
      from "EnrolledUsers" e
      join submission s on s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
      join "Attachment" a
        on a.id = s."attachmentId" and a."attachmentType" = 'ASSIGNMENT'
      left join "Class" k on k.id = a."classId"
      left join "Point" p on p."submissionId" = s.id
      where ${enrolledIn(scope)}
        and e."courseId" in (a."courseId", k."courseId")
      group by s.id, e.username
    ), runs as (
      select distinct on (t.username, t."attachmentId")
        t.username, t."attachmentId",
        r."visiblePassed" + r."hiddenPassed"
          = r."visibleTotal" + r."hiddenTotal" as passed
      from tries t join "SubmissionTestRun" r on r."submissionId" = t.id
      where r."visibleTotal" + r."hiddenTotal" > 0
      order by t.username, t."attachmentId", r."createdAt" desc
    ), best as (
      select distinct on (username, "attachmentId") *,
        max("submissionDate") over (partition by username, "attachmentId")
          as "handedInAt"
      from tries
      order by username, "attachmentId", score desc nulls last, id
    )
    select b.username, b."attachmentId" as "assignmentId", b."handedInAt",
      b.score, b."maxScore", r.passed as "allTestsPassed"
    from best b left join runs r using (username, "attachmentId")`;

interface PersonRow {
  username: string;
  mentorUsername: string | null;
  section: string | null;
  lastSeen: Date | null;
  lastClass: Date | null;
}

const peopleIn = (db: Db, scope: ReportScope) =>
  db.$queryRaw<PersonRow[]>`
    select u.username, u."lastSeen",
      (array_agg(e."mentorUsername" order by
        e."mentorUsername" is null, e."createdAt", e.id))[1] as "mentorUsername",
      min(e.section) as section,
      (
        select max(coalesce(k."startTime", k."createdAt"))
        from "Attendance" r join "Class" k on k.id = r."classId"
        where r.username = u.username and r.attended
          and k."courseId" = ${scope.courseId}
      ) as "lastClass"
    from "EnrolledUsers" e
    join "User" u on u.username = e.username and u.role = 'STUDENT'
    where ${enrolledIn(scope)}
    group by u.id`;

const assignmentsIn = (db: Db, courseId: string) =>
  db.attachment.findMany({
    where: {
      attachmentType: "ASSIGNMENT",
      OR: [{ courseId }, { courseId: null, class: { courseId } }],
    },
    select: {
      id: true,
      title: true,
      classId: true,
      createdAt: true,
      class: { select: { startTime: true, createdAt: true } },
    },
  });

const latest = (dates: (Date | null | undefined)[]) => {
  const times = dates.flatMap((date) => date?.getTime() ?? []);
  return times.length > 0 ? new Date(Math.max(...times)) : null;
};

export const markOf = ({ score, maxScore }: WorkRow) =>
  score === null ? null : { kind: "marked" as const, score, maxScore };

/** Every student with the same numbers that all parts of a report count. */
export async function studentsIn(db: Db, scope: ReportScope, now: Date) {
  const { courseId } = scope;
  const [histories, people, rows, assignments] = await Promise.all([
    attendanceHistory(db, {
      courseId,
      mentorUsername: scope.mentorUsername,
      section: scope.section,
      usernames: scope.username ? [scope.username] : undefined,
      until: now,
    }),
    peopleIn(db, scope),
    handedInWork(db, scope),
    assignmentsIn(db, courseId),
  ]);
  const mentors = await db.user.findMany({
    where: {
      username: { in: people.flatMap((row) => row.mentorUsername ?? []) },
    },
    select: { id: true, username: true, name: true, image: true },
  });
  const mentorOf = new Map(mentors.map((mentor) => [mentor.username, mentor]));
  const personOf = new Map(people.map((row) => [row.username, row]));
  const isInCourse = new Set(assignments.map(({ id }) => id));
  const work = rows.filter(({ assignmentId }) => isInCourse.has(assignmentId));
  const workOf = new Map<string, WorkRow[]>();
  for (const row of work) {
    const own = workOf.get(row.username);
    if (own) own.push(row);
    else workOf.set(row.username, [row]);
  }

  const students = histories.map((history) => {
    const { id, username, name, image, attended, held, last } = history;
    const own = workOf.get(username) ?? [];
    const row = personOf.get(username);
    const student: ReportStudent = {
      person: { id, username, name, image },
      mentor: mentorOf.get(row?.mentorUsername ?? "") ?? null,
      section: row?.section ?? null,
      attended,
      held,
      handedIn: own.length,
      work: assignments.length,
      average: averageMark(own.flatMap((item) => markOf(item) ?? [])),
      points: own.some(({ score }) => score !== null)
        ? own.reduce((sum, { score }) => sum + (score ?? 0), 0)
        : null,
      lastHere: latest([
        row?.lastSeen,
        row?.lastClass,
        ...own.map(({ handedInAt }) => handedInAt),
      ]),
    };
    return { ...student, last };
  });
  return { students, assignments, work };
}
