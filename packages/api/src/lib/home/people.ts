import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { People, Questions } from "../../schemas/home";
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

/** The latest questions that nobody has answered. */
export async function openQuestions(
  db: Db,
  courseIds: string[],
): Promise<Questions> {
  const doubts = await db.doubt.findMany({
    where: { courseId: { in: courseIds }, response: { none: {} } },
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
    text: (title?.trim() ? title : (description ?? ""))
      .trim()
      .slice(0, MAX_TEXT),
    person: user,
    courseId: doubt.courseId!,
    askedAt: doubt.createdAt,
  }));
}
