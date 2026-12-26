import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type {
  CourseMentors,
  CoursePeople,
  CoursePeopleInput,
  SetMentors,
} from "../../schemas/people";
import { toPage } from "../../schemas/common";
import { unmarkedByMentor } from "../home/people";
import { withLock } from "../idempotency";

const DAY = 24 * 60 * 60_000;
export const awaySince = (now: Date) => new Date(now.getTime() - 14 * DAY);

interface Scope {
  courseId: string;
  /** Only the own group, for a mentor. */
  mentorUsername?: string;
}

export const matches = (search: string | undefined) =>
  search
    ? Prisma.sql`(strpos(lower(name), lower(${search})) > 0
        or strpos(lower(username), lower(${search})) > 0)`
    : Prisma.sql`true`;

/**
 * The students `people` of a course. Somebody can be enrolled twice, then the
 * enrolment with a mentor counts.
 */
const studentsIn = ({ courseId, mentorUsername }: Scope) => Prisma.sql`
  enrolled as (
    select e.username, (array_agg(e."mentorUsername" order by
      e."mentorUsername" is null, e."createdAt", e.id))[1] as "mentorUsername"
    from "EnrolledUsers" e
    where e."courseId" = ${courseId} and ${
      mentorUsername
        ? Prisma.sql`e."mentorUsername" = ${mentorUsername}`
        : Prisma.sql`true`
    }
    group by e.username
  ),
  classes as (
    select a.username, max(coalesce(k."startTime", k."createdAt")) as last
    from "Attendance" a join "Class" k on k.id = a."classId"
    where k."courseId" = ${courseId} and a.attended group by a.username
  ),
  work as (
    select e.username, max(s."submissionDate") as last
    from submission s join "EnrolledUsers" e on e.id = s."enrolledUserId"
    where e."courseId" = ${courseId} and s.status = 'SUBMITTED'
    group by e.username
  ),
  people as (
    select u.id, u.username, u.name, u.image, enrolled."mentorUsername",
      greatest(u."lastSeen", classes.last, work.last) as "lastHere"
    from enrolled
    join "User" u on u.username = enrolled.username and u.role = 'STUDENT'
    left join classes on classes.username = u.username
    left join work on work.username = u.username
  )`;

const PERSON = { id: true, username: true, name: true, image: true } as const;

export async function coursePeople(
  db: Db,
  scope: Scope,
  { group, search, page, limit }: Omit<CoursePeopleInput, "courseId">,
  now = new Date(),
): Promise<CoursePeople> {
  const inGroup = {
    all: Prisma.sql`true`,
    withoutMentor: Prisma.sql`"mentorUsername" is null`,
    away: Prisma.sql`"lastHere" < ${awaySince(now)}`,
    never: Prisma.sql`"lastHere" is null`,
  };
  const listed = Prisma.sql`${inGroup[group]} and ${matches(search)}`;
  const [rows, [counts]] = await Promise.all([
    db.$queryRaw<
      {
        id: string;
        username: string;
        name: string;
        image: string | null;
        mentorUsername: string | null;
        lastHere: Date | null;
      }[]
    >`
      with ${studentsIn(scope)}
      select * from people where ${listed}
      order by lower(name), username
      limit ${limit} offset ${(page - 1) * limit}`,
    db.$queryRaw<(CoursePeople["counts"] & { total: number })[]>`
      with ${studentsIn(scope)}
      select count(*)::int as "all",
        (count(*) filter (where ${inGroup.withoutMentor}))::int
          as "withoutMentor",
        (count(*) filter (where ${inGroup.away}))::int as away,
        (count(*) filter (where ${inGroup.never}))::int as never,
        (count(*) filter (where ${listed}))::int as total
      from people`,
  ]);
  const mentors = await db.user.findMany({
    where: {
      username: { in: rows.flatMap((row) => row.mentorUsername ?? []) },
    },
    select: PERSON,
  });
  const mentorOf = new Map(mentors.map((mentor) => [mentor.username, mentor]));
  const { total = 0, ...byGroup } = counts ?? {
    ...{ all: 0, withoutMentor: 0, away: 0, never: 0 },
  };
  return {
    ...toPage(
      rows.map(({ mentorUsername, lastHere, ...person }) => ({
        person,
        mentor: mentorOf.get(mentorUsername ?? "") ?? null,
        lastHere,
      })),
      total,
      { page, limit },
    ),
    counts: byGroup,
  };
}

/** By name, never by how much waits with them. */
export async function courseMentors(
  db: Db,
  courseId: string,
  now = new Date(),
): Promise<CourseMentors> {
  const [mentors, piles] = await Promise.all([
    db.$queryRaw<
      {
        id: string;
        username: string;
        name: string;
        image: string | null;
        students: number;
        lastHere: Date | null;
      }[]
    >`
      select m.id, m.username, m.name, m.image, m."lastSeen" as "lastHere", (
        select count(distinct s.username) from "EnrolledUsers" s
        join "User" u on u.username = s.username and u.role = 'STUDENT'
        where s."courseId" = ${courseId} and s."mentorUsername" = m.username
      )::int as students
      from "User" m
      where exists (
        select 1 from "EnrolledUsers" e where e."courseId" = ${courseId} and (
          (e.username = m.username and m.role = 'MENTOR')
          or e."mentorUsername" = m.username
        )
      )
      order by lower(m.name), m.username`,
    unmarkedByMentor(db, [courseId], now),
  ]);
  const pileOf = new Map(piles.map((pile) => [pile.mentorUsername, pile]));
  return mentors.map(({ students, lastHere, ...person }) => ({
    person,
    students,
    lastHere,
    toMark: pileOf.get(person.username)?.toMark ?? 0,
  }));
}

/** Everybody without a mentor at once, to share them out. */
export const withoutMentor = (db: Db, courseId: string) =>
  db.$queryRaw<
    { id: string; username: string; name: string; image: string | null }[]
  >`
    with ${studentsIn({ courseId })}
    select id, username, name, image from people
    where "mentorUsername" is null
    order by lower(name), username limit 2000`;

/** Gives many students their mentor in one go: all of them, or none. */
export async function setMentors(
  db: Db,
  organizationId: string | null,
  { courseId, students }: SetMentors,
) {
  const usernames = [
    ...new Set(students.flatMap((row) => row.mentorUsername ?? [])),
  ];
  const mentors = await db.user.findMany({
    where: {
      username: { in: usernames },
      organizationId,
      role: { in: ["MENTOR", "INSTRUCTOR"] },
      disabledAt: null,
    },
    select: { id: true, username: true },
  });
  if (mentors.length !== usernames.length) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Mentor not found" });
  }
  return withLock(db, ["course-people", courseId], async (tx) => {
    const updated = await tx.$executeRaw`
      update "EnrolledUsers" target
      set "mentorUsername" = wanted.mentor, "updatedAt" = now()
      from (
        select distinct on (e.username) e.id, w.mentor
        from "EnrolledUsers" e
        join unnest(
          ${students.map((row) => row.username)}::text[],
          ${students.map((row) => row.mentorUsername)}::text[]
        ) as w(username, mentor) on w.username = e.username
        where e."courseId" = ${courseId}
        order by e.username, e."mentorUsername" is null, e."createdAt", e.id
      ) wanted
      where target.id = wanted.id`;
    if (updated !== students.length) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "One of these students is not in the course any more",
      });
    }
    // A mentor belongs to the chat of the course.
    const group = await tx.chatGroup.findFirst({
      where: { courseId, type: "COURSE" },
      select: { id: true },
    });
    if (group) {
      await tx.groupMember.createMany({
        data: mentors.map(({ id }) => ({
          groupId: group.id,
          userId: id,
          role: "MEMBER" as const,
        })),
        skipDuplicates: true,
      });
    }
    return { updated };
  });
}
