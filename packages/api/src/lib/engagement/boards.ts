import type { Db } from "@tutly/db";
import type { WeekKey } from "@tutly/utils/engagement";
import { Prisma } from "@tutly/db/client";
import { addDays, LEAGUE, weekKeyOf } from "@tutly/utils/engagement";

import { toRankRow } from "./league-view";
import { isInResult, isInWeek } from "./ledger";

/** One star cannot carry a group. */
const MAX_COUNTED = 100;
const TOP = 10;

interface Viewer {
  id: string;
  username: string;
  role: string;
}

/** Every student of a course with the mentor they have now. */
const groupSql = (courseId: string) => Prisma.sql`
  select distinct on (u.id) u.id as "userId", e."mentorUsername"
  from "EnrolledUsers" e
  join "User" u on u.username = e.username
    and u.role = 'STUDENT' and u."disabledAt" is null
  where e."courseId" = ${courseId}
  order by u.id, e."createdAt" desc`;

/** How a group does this week and did last week, by points of this course. */
async function averageOf(
  db: Db,
  courseId: string,
  mentorUsername: string,
  week: WeekKey,
) {
  const average = (which: WeekKey) => Prisma.sql`
    coalesce(round(avg(least(${MAX_COUNTED}, greatest(0, coalesce((
      select sum(p.points) from "PointEvent" p
      where p."userId" = member."userId" and p."courseId" = ${courseId}
        and ${isInWeek(Prisma.sql`p.day`, which)}
        and ${isInResult(Prisma.sql`p."createdAt"`, which)}
    ), 0)))), 1), 0)::float`;
  const [group] = await db.$queryRaw<
    { members: number; average: number; lastWeek: number }[]
  >`
    with member as (${groupSql(courseId)})
    select count(*)::int as members, ${average(week)} as average,
      ${average(addDays(week, -7))} as "lastWeek"
    from member where "mentorUsername" = ${mentorUsername}`;
  return group ?? { members: 0, average: 0, lastWeek: 0 };
}

/**
 * The student's own group beside its own last week. Never beside other groups,
 * and never with the name of a mentor.
 */
export async function ownGroup(
  db: Db,
  { username }: Viewer,
  courseId: string,
  now: Date,
) {
  const own = await db.enrolledUsers.findFirst({
    where: { courseId, username },
    orderBy: { createdAt: "desc" },
    select: { mentorUsername: true },
  });
  if (!own?.mentorUsername) return null;
  const week = weekKeyOf(now);
  const { members, average, lastWeek } = await averageOf(
    db,
    courseId,
    own.mentorUsername,
    week,
  );
  // With fewer members, the average would show what one person did.
  if (members < LEAGUE.minRanked) return null;
  return average > 0 || lastWeek > 0 ? { average, lastWeek } : null;
}

/**
 * Where a student is among everybody in the course: the place in the upper
 * half, and only the way to the middle in the lower one. The place there is
 * not even sent.
 */
export async function courseStanding(
  db: Db,
  { id: userId }: Viewer,
  courseId: string,
) {
  const [own] = await db.$queryRaw<
    {
      points: number;
      place: number;
      total: number;
      started: number;
      middle: number;
    }[]
  >`
    with member as (${groupSql(courseId)}), scored as (
      select member."userId",
        greatest(0, coalesce(sum(p.points), 0))::int as points
      from member left join "PointEvent" p
        on p."userId" = member."userId" and p."courseId" = ${courseId}
      group by 1
    ), crowd as (
      select count(*)::int as total,
        (count(*) filter (where points > 0))::int as started,
        percentile_disc(0.5) within group (order by points desc) as middle
      from scored
    )
    select scored.points, crowd.*,
      1 + (select count(*) from scored one where one.points > scored.points)::int
        as place
    from scored, crowd where scored."userId" = ${userId}`;
  if (!own || own.started < LEAGUE.minRanked) return null;
  const { points, place, total, middle } = own;
  if (points === 0) return { kind: "NOT_STARTED" as const };
  if (points < middle)
    return { kind: "LOWER_HALF" as const, toMiddle: middle - points };
  const isUpperQuarter = place * 4 <= total;
  return { kind: "UPPER_HALF" as const, place, total, isUpperQuarter };
}

interface BoardRow {
  userId: string;
  username: string;
  name: string;
  image: string | null;
  nickname: string | null;
  points: number;
  place: number;
  classOpenPoints?: number;
}

/** Who it is, and how much rests on classes that were open. Only for staff. */
const toBoardRow = (row: BoardRow, viewer: Viewer) => ({
  ...toRankRow(row, viewer.id),
  // Staff see the same person, and the same colour, in every list.
  key: row.userId,
  student: { username: row.username, name: row.name, image: row.image },
  classOpenPoints: row.classOpenPoints ?? 0,
});

/** Everyone in a mentor's own group, also those who have not started. */
export async function mentorGroupBoard(
  db: Db,
  viewer: Viewer,
  courseId: string,
  now: Date,
) {
  if (viewer.role !== "MENTOR") return null;
  const week = weekKeyOf(now);
  const [{ members, average, lastWeek }, rows] = await Promise.all([
    averageOf(db, courseId, viewer.username, week),
    db.$queryRaw<BoardRow[]>`
      with member as (${groupSql(courseId)}), earned as (
        select u.id as "userId", u.username, u.name, u.image, s.nickname,
          greatest(0, coalesce(sum(p.points), 0))::int as points,
          coalesce(sum(p.points) filter (where p.basis like 'CLASS_OPEN:%'), 0)
            ::int as "classOpenPoints"
        from member
        join "User" u on u.id = member."userId"
        left join "Profile" s on s."userId" = u.id
        left join "PointEvent" p on p."userId" = u.id
          and p."courseId" = ${courseId}
          and ${isInWeek(Prisma.sql`p.day`, week)}
        where member."mentorUsername" = ${viewer.username}
        group by u.id, s.id
      )
      select *, rank() over (order by points desc)::int as place from earned
      order by place, name`,
  ]);
  if (members === 0) return null;
  return {
    average,
    lastWeek,
    rows: rows.map((row) => toBoardRow(row, viewer)),
  };
}

/** The first ten of a course by all points ever earned in it, for its staff. */
export async function courseTopBoard(db: Db, viewer: Viewer, courseId: string) {
  const rows = await db.$queryRaw<BoardRow[]>`
    with total as (
      select "userId", sum(points)::int as points,
        coalesce(sum(points) filter (where basis like 'CLASS_OPEN:%'), 0)::int
          as "classOpenPoints"
      from "PointEvent"
      where "courseId" = ${courseId} group by 1 having sum(points) > 0
    )
    select total.*, u.username, u.name, u.image, s.nickname,
      rank() over (order by points desc)::int as place
    from total
    join "User" u on u.id = total."userId"
      and u.role = 'STUDENT' and u."disabledAt" is null
    left join "Profile" s on s."userId" = u.id
    where not coalesce(s."hiddenFromRankings", false)
    order by place, coalesce(s.nickname, u.name), "userId" limit ${TOP}`;
  return rows.map((row) => toBoardRow(row, viewer));
}

const AUDIT_WEEKS = 4;
/** Below this, even a week far above the usual one is nothing special. */
const JUMP_POINTS = 60;
const JUMP_FACTOR = 3;
/** Two classes' worth of open pages. */
const OPEN_POINTS = 6;

/** Weeks worth a look by staff. Nothing happens by itself. */
export async function auditWeek(db: Db, courseId: string, week: WeekKey) {
  const rows = await db.$queryRaw<
    {
      id: string;
      username: string;
      name: string;
      image: string | null;
      points: number;
      classOpenPoints: number;
      usual: number;
    }[]
  >`
    with earned as (
      select "userId",
        coalesce(sum(points) filter (where day >= ${week}), 0)::int as points,
        coalesce(sum(points) filter (
          where day >= ${week} and basis like 'CLASS_OPEN:%'
        ), 0)::int as "classOpenPoints",
        (coalesce(sum(points) filter (where day < ${week}), 0)
          / ${AUDIT_WEEKS}::float) as usual
      from "PointEvent"
      where "courseId" = ${courseId}
        and day between ${addDays(week, -7 * AUDIT_WEEKS)} and ${addDays(week, 6)}
      group by 1
    )
    select u.id, u.username, u.name, u.image, earned.points,
      earned."classOpenPoints", earned.usual
    from earned join "User" u on u.id = earned."userId" and u.role = 'STUDENT'
    where (earned.usual > 0 and earned.points >= ${JUMP_POINTS}
        and earned.points >= ${JUMP_FACTOR} * earned.usual)
      or (earned."classOpenPoints" >= ${OPEN_POINTS}
        and earned."classOpenPoints" * 2 >= earned.points)
    order by earned.points desc, u.name`;
  return rows.map(({ points, classOpenPoints, usual, ...student }) => {
    const isJump =
      usual > 0 && points >= JUMP_POINTS && points >= JUMP_FACTOR * usual;
    const isMostlyOpen =
      classOpenPoints >= OPEN_POINTS && classOpenPoints * 2 >= points;
    return {
      student,
      points,
      classOpenPoints,
      reasons: [
        ...(isJump ? (["SUDDEN_JUMP"] as const) : []),
        ...(isMostlyOpen ? (["MOSTLY_CLASS_OPEN"] as const) : []),
      ],
    };
  });
}
