import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { AllQuestions, People, Questions } from "../../schemas/home";
import { classNumbers } from "../class-numbers";
import { IS_MARKED } from "../marked";
import { MISSED_IN_A_ROW, studentNeeds } from "./needs";
import { PERSON } from "./own-course";

const SHOWN = 3;
const MAX_TEXT = 280;

interface Pile {
  mentorUsername: string;
  toMark: number;
  since: Date | null;
  older: number;
}

/** Work from before this moment belongs to the old pile. */
export const oldPileUntil = (now: Date) =>
  new Date(now.getTime() - 30 * 24 * 60 * 60_000);

/** Work without a mark, with the same rule as the evaluation pages. */
export const unmarkedByMentor = (db: Db, courseIds: string[], now: Date) =>
  piles<Pile>(db, courseIds, now, Prisma.sql`e."mentorUsername"`);

/** The same, and the students of a mentor may be in several sections. */
export const unmarkedBySection = (db: Db, courseId: string, now: Date) =>
  piles<Pile & { section: string | null }>(
    db,
    [courseId],
    now,
    Prisma.sql`e."mentorUsername", e.section`,
  );

export const unmarkedByCourse = (db: Db, courseIds: string[], now: Date) =>
  piles<Omit<Pile, "mentorUsername"> & { courseId: string }>(
    db,
    courseIds,
    now,
    Prisma.sql`e."courseId"`,
  );

function piles<T>(db: Db, courseIds: string[], now: Date, by: Prisma.Sql) {
  const recently = oldPileUntil(now);
  return db.$queryRaw<T[]>`
    select ${by},
      (count(*) filter (where s."submissionDate" >= ${recently}))::int
        as "toMark",
      min(s."submissionDate") filter (where s."submissionDate" >= ${recently})
        as since,
      (count(*) filter (where s."submissionDate" < ${recently}))::int as older
    from "EnrolledUsers" e
    join submission s on s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
    where e."courseId" = any(${courseIds}::text[])
      and e."mentorUsername" is not null and not ${IS_MARKED}
    group by ${by}`;
}

export async function peopleOf(
  db: Db,
  courseIds: string[],
  now = new Date(),
): Promise<People> {
  if (courseIds.length === 0) return { mentors: [], lookAt: [] };
  const [piles, enrolments, { histories, needs }] = await Promise.all([
    unmarkedByMentor(db, courseIds, now),
    db.enrolledUsers.findMany({
      where: { courseId: { in: courseIds }, mentorUsername: { not: null } },
      select: { username: true, courseId: true, mentorUsername: true },
    }),
    studentNeeds(db, { courseIds }, now),
  ]);

  const missing = new Set(
    histories
      .filter(({ missedInARow }) => missedInARow >= MISSED_IN_A_ROW)
      .map(({ courseId, username }) => `${courseId} ${username}`),
  );
  const missingOf = new Map<string, number>();
  for (const { courseId, username, mentorUsername } of enrolments) {
    if (!mentorUsername || !missing.has(`${courseId} ${username}`)) continue;
    missingOf.set(mentorUsername, (missingOf.get(mentorUsername) ?? 0) + 1);
  }
  const pileOf = new Map(piles.map((pile) => [pile.mentorUsername, pile]));
  const people = await db.user.findMany({
    where: { username: { in: [...pileOf.keys(), ...missingOf.keys()] } },
    select: PERSON,
    orderBy: { username: "asc" },
  });

  const mentors = people.map((person) => {
    const pile = pileOf.get(person.username);
    return {
      person,
      toMark: pile?.toMark ?? 0,
      since: pile?.since ?? null,
      older: pile?.older ?? 0,
      missing: missingOf.get(person.username) ?? 0,
    };
  });
  return {
    mentors: mentors.sort(
      (a, b) =>
        b.toMark - a.toMark || b.missing - a.missing || b.older - a.older,
    ),
    lookAt: needs.slice(0, SHOWN),
  };
}

/** Somebody who teaches has answered. Classmates may only guess. */
const isAnswered = {
  response: { some: { user: { role: { not: "STUDENT" } } } },
} as const satisfies Prisma.DoubtWhereInput;

const questionText = (title: string | null, description: string | null) =>
  (title?.trim() ? title : (description ?? "")).trim().slice(0, MAX_TEXT);

/** The latest questions that nobody who teaches has answered. */
export async function openQuestions(
  db: Db,
  courseIds: string[],
): Promise<Questions> {
  const doubts = await db.doubt.findMany({
    where: { courseId: { in: courseIds }, NOT: isAnswered },
    select: {
      id: true,
      title: true,
      description: true,
      courseId: true,
      createdAt: true,
      user: { select: PERSON },
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: SHOWN,
  });
  return doubts.map(({ user, title, description, ...doubt }) => ({
    id: doubt.id,
    text: questionText(title, description),
    person: user,
    courseId: doubt.courseId!,
    askedAt: doubt.createdAt,
  }));
}

/** Nobody who teaches has answered `d`, but a classmate has, or not. */
const waitingFor = (courseIds: string[], hasMates: boolean) => Prisma.sql`
  d."courseId" = any(${courseIds}::text[])
  and not exists (
    select 1 from "Response" r join "User" u on u.id = r."userId"
    where r."doubtId" = d.id and u.role <> 'STUDENT'
  )
  and exists (
    select 1 from "Response" r
    where r."doubtId" = d.id and r."userId" <> d."userId"
  ) = ${hasMates}`;

/** Who has waited longest comes first. `mates`: classmates have answered. */
export async function allQuestions(
  db: Db,
  courseIds: string[],
  { mates, limit, cursor }: { mates: boolean; limit: number; cursor?: string },
): Promise<AllQuestions> {
  const found = await db.$queryRaw<{ id: string }[]>`
    select d.id from "Doubt" d
    where ${waitingFor(courseIds, mates)}
      ${
        cursor
          ? Prisma.sql`and (d."createdAt", d.id) >
              (select "createdAt", id from "Doubt" where id = ${cursor})`
          : Prisma.empty
      }
    order by d."createdAt", d.id limit ${limit + 1}`;
  const ids = found.slice(0, limit).map(({ id }) => id);
  const rows = await db.doubt.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      title: true,
      description: true,
      atSec: true,
      createdAt: true,
      userId: true,
      user: { select: PERSON },
      course: { select: { id: true, title: true } },
      class: { select: { id: true, title: true } },
      response: {
        select: {
          userId: true,
          description: true,
          user: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const withClass = rows.flatMap((row) =>
    row.class && row.course ? row.course.id : [],
  );
  const numbers = classNumbers(
    await db.$queryRaw<
      { id: string; courseId: string | null; title: string }[]
    >`
      select id, "courseId", title from "Class"
      where "courseId" = any(${[...new Set(withClass)]}::text[])
      order by coalesce("startTime", "createdAt"), id`,
  );
  return {
    items: rows.map(({ user, userId, response, ...doubt }) => {
      const answer = response.find((reply) => reply.userId !== userId);
      return {
        id: doubt.id,
        text: questionText(doubt.title, doubt.description),
        person: user,
        course: doubt.course!,
        class: doubt.class && {
          ...doubt.class,
          number: numbers.get(doubt.class.id) ?? null,
        },
        atSec: doubt.atSec,
        askedAt: doubt.createdAt,
        answer: answer
          ? {
              by: answer.user.name,
              text: (answer.description ?? "").slice(0, MAX_TEXT),
            }
          : null,
      };
    }),
    nextCursor: found.length > limit ? ids[ids.length - 1]! : null,
  };
}

/** How many wait in each course, for the tabs. */
export async function countQuestions(db: Db, courseIds: string[]) {
  const rows = await db.$queryRaw<{ courseId: string; waiting: number }[]>`
    select d."courseId", count(*)::int as waiting from "Doubt" d
    where ${waitingFor(courseIds, false)} group by d."courseId"`;
  const counts = new Map(rows.map((row) => [row.courseId, row.waiting]));
  return courseIds.map((courseId) => ({
    courseId,
    waiting: counts.get(courseId) ?? 0,
  }));
}
