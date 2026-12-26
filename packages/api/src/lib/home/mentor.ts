import type { Db } from "@tutly/db";

import type { Groups, Present, ToMark } from "../../schemas/home";
import type { Group } from "./mentor-needs";
import { IS_EVALUATED } from "../assignment-lists";
import { attendanceClass } from "../attendance-class";
import { numbersOf } from "../class-numbers";
import { readTestNames } from "../test-names";
import { oldPileUntil, unmarkedByMentor } from "./people";

const SHOWN_WORK = 5;
const SHOWN_CLASSES = 10;

/** The running courses with a group of the mentor, or all when none is left. */
export async function groupsOf(
  db: Db,
  mentorUsername: string,
  now = new Date(),
): Promise<Groups> {
  const rows = await db.$queryRaw<(Groups[number] & { isOver: boolean })[]>`
    select c.id, c.title, coalesce(c."endDate" < ${now}, false) as "isOver",
      (count(distinct e.username) filter (
        where e."mentorUsername" = ${mentorUsername}
      ))::int as students,
      count(distinct e.username)::int as "inCourse",
      (
        select g.id from "ChatGroup" g
        where g."courseId" = c.id and g.type = 'MENTOR'
          and g."mentorUsername" = ${mentorUsername} and g."archivedAt" is null
        order by g."createdAt", g.id limit 1
      ) as "chatId"
    from "Course" c
    join "EnrolledUsers" e on e."courseId" = c.id
    join "User" u on u.username = e.username and u.role = 'STUDENT'
    where c."isPublished" and c.id in (
      select "courseId" from "EnrolledUsers"
      where "mentorUsername" = ${mentorUsername}
    )
    group by c.id order by c."createdAt" desc, c.id`;
  const running = rows.filter(({ isOver }) => !isOver);
  return (running.length > 0 ? running : rows).map((group) => ({
    id: group.id,
    title: group.title,
    students: group.students,
    inCourse: group.inCourse,
    chatId: group.chatId,
  }));
}

interface WorkRow {
  submissionId: string;
  submittedAt: Date;
  id: string;
  username: string;
  name: string;
  image: string | null;
  workId: string;
  title: string;
  testNames: unknown;
  passed: number | null;
  total: number | null;
}

/** Hand-ins of the group without a mark, the latest first. */
export async function workToMark(
  db: Db,
  { courseId, mentorUsername }: Group,
  now = new Date(),
): Promise<ToMark> {
  const [piles, rows] = await Promise.all([
    unmarkedByMentor(db, [courseId], now),
    db.$queryRaw<WorkRow[]>`
      select s.id as "submissionId", s."submissionDate" as "submittedAt",
        u.id, u.username, u.name, u.image, a.id as "workId", a.title,
        a."testNames", run.passed, run.total
      from "EnrolledUsers" e
      join submission s on s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
      join "User" u on u.username = e.username
      join "Attachment" a on a.id = s."attachmentId"
      left join lateral (
        select x."visiblePassed" as passed, x."visibleTotal" as total
        from "SubmissionTestRun" x
        where x."submissionId" = s.id and x."visibleTotal" > 0
        order by x."createdAt" desc limit 1
      ) run on true
      where e."courseId" = ${courseId}
        and e."mentorUsername" = ${mentorUsername}
        and s."submissionDate" >= ${oldPileUntil(now)}
        and not ${IS_EVALUATED}
      order by s."submissionDate" desc, s.id limit ${SHOWN_WORK}`,
  ]);
  const pile = piles.find((row) => row.mentorUsername === mentorUsername);
  return {
    total: pile?.toMark ?? 0,
    older: pile?.older ?? 0,
    items: rows.map(({ id, username, name, image, passed, total, ...row }) => ({
      submissionId: row.submissionId,
      person: { id, username, name, image },
      work: {
        id: row.workId,
        title: row.title,
        topic: readTestNames(row.testNames).topics[0] ?? null,
      },
      submittedAt: row.submittedAt,
      tests: passed !== null && total !== null ? { passed, total } : null,
    })),
  };
}

interface PresentRow {
  id: string;
  title: string;
  heldAt: Date;
  groupPresent: number;
  groupStudents: number;
  present: number;
  students: number;
}

/** The last classes with attendance: how many came, of the group and of all. */
export async function presentIn(
  db: Db,
  { courseId, mentorUsername }: Group,
  now = new Date(),
): Promise<Present> {
  const [rows, numbers] = await Promise.all([
    db.$queryRaw<PresentRow[]>`
      with held as (
        select k.id, k.title, coalesce(k."startTime", k."createdAt") as "heldAt"
        from "Class" k where k."courseId" = ${courseId}
          and coalesce(k."startTime", k."createdAt") <= ${now}
          and exists (select 1 from "Attendance" a where a."classId" = k.id)
        order by "heldAt" desc, k.id desc limit ${SHOWN_CLASSES}
      ), students as (
        select e.username, min(e."startDate") as "joinedAt",
          coalesce(bool_or(e."mentorUsername" = ${mentorUsername}), false)
            as "isOwn"
        from "EnrolledUsers" e
        join "User" u on u.username = e.username and u.role = 'STUDENT'
        where e."courseId" = ${courseId} group by e.username
      )
      select h.id, h.title, h."heldAt",
        (count(*) filter (where s."isOwn" and r.attended))::int
          as "groupPresent",
        (count(*) filter (where s."isOwn"))::int as "groupStudents",
        (count(*) filter (where r.attended))::int as present,
        count(*)::int as students
      from held h cross join students s
      left join "Attendance" r on r."classId" = h.id
        and r.username = s.username
      where r.id is not null or h."heldAt" >=
        date_trunc('day', s."joinedAt" + interval '330 minutes')
          - interval '330 minutes'
      group by h.id, h.title, h."heldAt"
      order by h."heldAt", h.id`,
    numbersOf(db, courseId),
  ]);
  const newest = rows[rows.length - 1];
  const scope = { courseId, mentorUsername };
  return {
    last: newest
      ? await attendanceClass(db, { ...scope, classId: newest.id })
      : null,
    classes: rows.map((row) => ({
      id: row.id,
      number: numbers.get(row.id) ?? null,
      title: row.title,
      heldAt: row.heldAt,
      group: { present: row.groupPresent, students: row.groupStudents },
      course: { present: row.present, students: row.students },
    })),
  };
}
