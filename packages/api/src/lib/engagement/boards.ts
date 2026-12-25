import type { Db } from "@tutly/db";
import type { WeekKey } from "@tutly/utils/engagement";
import { Prisma } from "@tutly/db/client";
import { addDays, endOfWeek, LEAGUE, weekKeyOf } from "@tutly/utils/engagement";

import { toRankRow } from "./league-view";
import { isInResult, isInWeek } from "./ledger";

/** One star cannot carry a group. */
const MAX_COUNTED = 100;
/** With fewer members, an average would show what one person did. */
const MIN_RACING = 3;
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

/** Points of the course only, so other courses cannot decide its race. */
const averagesOf = (db: Db, courseId: string, week: WeekKey) => {
  const average = (which: WeekKey) => Prisma.sql`
    round(avg(least(${MAX_COUNTED}, greatest(0, coalesce((
      select sum(p.points) from "PointEvent" p
      where p."userId" = member."userId" and p."courseId" = ${courseId}
        and ${isInWeek(Prisma.sql`p.day`, which)}
        and ${isInResult(Prisma.sql`p."createdAt"`, which)}
    ), 0)))), 1)::float`;
  return db.$queryRaw<
    {
      mentorUsername: string;
      members: number;
      average: number;
      lastWeek: number;
    }[]
  >`
    with member as (${groupSql(courseId)})
    select "mentorUsername", count(*)::int as members,
      ${average(week)} as average,
      ${average(addDays(week, -7))} as "lastWeek"
    from member where "mentorUsername" is not null
    group by 1`;
};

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

/** Staff also see who it is and how much rests on classes that were open. */
const toBoardRow = (row: BoardRow, viewer: Viewer, isStaff: boolean) => ({
  ...toRankRow(row, viewer.id),
  student: isStaff
    ? { username: row.username, name: row.name, image: row.image }
    : null,
  classOpenPoints: isStaff ? (row.classOpenPoints ?? 0) : null,
});

export async function mentorGroupBoard(
  db: Db,
  viewer: Viewer,
  courseId: string,
  now: Date,
) {
  const weekKey = weekKeyOf(now);
  const isMentor = viewer.role === "MENTOR";
  const own = await db.enrolledUsers.findFirst({
    where: {
      courseId,
      ...(isMentor
        ? { mentorUsername: viewer.username, user: { role: "STUDENT" } }
        : { username: viewer.username }),
    },
    orderBy: { createdAt: "desc" },
    select: { mentorUsername: true },
  });
  const mentorUsername = own?.mentorUsername;
  if (!mentorUsername) return null;

  const [averages, settings, rows, mine] = await Promise.all([
    averagesOf(db, courseId, weekKey),
    db.profile.findUnique({
      where: { userId: viewer.id },
      select: { hiddenFromRankings: true },
    }),
    db.$queryRaw<BoardRow[]>`
      with member as (${groupSql(courseId)}), earned as (
        select u.id as "userId", u.username, u.name, u.image,
          s.nickname,
          coalesce(s."hiddenFromRankings", false) as hidden,
          greatest(0, coalesce(sum(p.points), 0))::int as points,
          coalesce(sum(p.points) filter (where p.basis like 'CLASS_OPEN:%'), 0)
            ::int as "classOpenPoints"
        from member
        join "User" u on u.id = member."userId"
        left join "Profile" s on s."userId" = u.id
        left join "PointEvent" p on p."userId" = u.id
          and p."courseId" = ${courseId}
          and ${isInWeek(Prisma.sql`p.day`, weekKey)}
        where member."mentorUsername" = ${mentorUsername}
        group by u.id, s.id
      )
      select *, rank() over (order by points desc)::int as place from earned
      where ${isMentor ? Prisma.sql`true` : Prisma.sql`points > 0 and not hidden`}
      order by place, name`,
    db.pointEvent.aggregate({
      where: {
        userId: viewer.id,
        courseId,
        day: { gte: weekKey, lte: addDays(weekKey, 6) },
      },
      _sum: { points: true },
    }),
  ]);
  const group = averages.find((one) => one.mentorUsername === mentorUsername);
  const racing = averages.filter(
    (one) => one.mentorUsername !== mentorUsername && one.members >= MIN_RACING,
  );
  const people = await db.user.findMany({
    where: {
      username: {
        in: [mentorUsername, ...racing.map((one) => one.mentorUsername)],
      },
    },
    select: { username: true, name: true, image: true },
  });
  const personOf = (username: string) =>
    people.find((person) => person.username === username) ?? {
      username,
      name: username,
      image: null,
    };

  const members = group?.members ?? 0;
  const average = group?.average ?? 0;
  const isTooSmall = !isMentor && members < LEAGUE.minRanked;
  return {
    status: isTooSmall
      ? ("TOO_SMALL" as const)
      : average > 0
        ? ("READY" as const)
        : ("NOT_STARTED" as const),
    weekKey,
    endsAt: endOfWeek(weekKey),
    mentor: personOf(mentorUsername),
    members,
    average,
    lastWeekAverage: group?.lastWeek ?? 0,
    otherGroups: racing
      .sort((a, b) => b.average - a.average)
      .map((one) => ({
        mentor: personOf(one.mentorUsername),
        average: one.average,
      })),
    rows: isTooSmall
      ? []
      : rows.map((row) => toBoardRow(row, viewer, isMentor)),
    myPoints: Math.max(0, mine._sum.points ?? 0),
    isHidden: settings?.hiddenFromRankings ?? false,
  };
}

/** All points ever earned in the course. The viewer's place is only for them. */
export async function courseTopBoard(
  db: Db,
  viewer: Viewer,
  courseId: string,
  isStaff: boolean,
) {
  const [rows, settings] = await Promise.all([
    db.$queryRaw<(BoardRow & { listed: number; isOwn: boolean })[]>`
      with total as (
        select "userId", sum(points)::int as points from "PointEvent"
        where "courseId" = ${courseId} group by 1 having sum(points) > 0
      ), person as (
        select total.*, u.username, u.name, u.image,
          s.nickname, coalesce(s."hiddenFromRankings", false) as hidden
        from total
        join "User" u on u.id = total."userId"
          and u.role = 'STUDENT' and u."disabledAt" is null
        left join "Profile" s on s."userId" = u.id
      ), visible as (
        select *, rank() over (order by points desc)::int as place,
          count(*) over ()::int as listed
        from person where not hidden
      ), top as (
        select * from visible order by place, coalesce(nickname, name), "userId"
        limit ${TOP}
      )
      select *, false as "isOwn" from top
      union all
      select person.*,
        1 + (select count(*) from visible v where v.points > person.points)::int,
        (select count(*) from visible)::int, true
      from person where "userId" = ${viewer.id}`,
    db.profile.findUnique({
      where: { userId: viewer.id },
      select: { hiddenFromRankings: true },
    }),
  ]);
  const listed = rows[0]?.listed ?? 0;
  const mine = rows.find((row) => row.isOwn);
  const status =
    listed === 0
      ? ("NOT_STARTED" as const)
      : listed < LEAGUE.minRanked && !isStaff
        ? ("TOO_FEW" as const)
        : ("READY" as const);
  const isReady = status === "READY";
  const top = isReady ? rows.filter((row) => !row.isOwn) : [];

  const open = isStaff
    ? await db.pointEvent.groupBy({
        by: ["userId"],
        where: {
          courseId,
          userId: { in: top.map((row) => row.userId) },
          basis: { startsWith: "CLASS_OPEN:" },
        },
        _sum: { points: true },
      })
    : [];
  return {
    status,
    rows: top.map((row) => {
      const classOpenPoints =
        open.find((one) => one.userId === row.userId)?._sum.points ?? 0;
      return toBoardRow({ ...row, classOpenPoints }, viewer, isStaff);
    }),
    me: isReady && mine ? toBoardRow(mine, viewer, false) : null,
    myPoints: mine?.points ?? 0,
    isHidden: settings?.hiddenFromRankings ?? false,
  };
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
    select u.username, u.name, u.image, earned.points,
      earned."classOpenPoints", earned.usual
    from earned join "User" u on u.id = earned."userId" and u.role = 'STUDENT'
    where (earned.usual > 0 and earned.points >= ${JUMP_POINTS}
        and earned.points >= ${JUMP_FACTOR} * earned.usual)
      or (earned."classOpenPoints" >= ${OPEN_POINTS}
        and earned."classOpenPoints" * 2 >= earned.points)
    order by earned.points desc, u.name`;
  return rows.map(
    ({ username, name, image, points, classOpenPoints, usual }) => {
      const isJump =
        usual > 0 && points >= JUMP_POINTS && points >= JUMP_FACTOR * usual;
      const isMostlyOpen =
        classOpenPoints >= OPEN_POINTS && classOpenPoints * 2 >= points;
      return {
        student: { username, name, image },
        points,
        classOpenPoints,
        reasons: [
          ...(isJump ? (["SUDDEN_JUMP"] as const) : []),
          ...(isMostlyOpen ? (["MOSTLY_CLASS_OPEN"] as const) : []),
        ],
      };
    },
  );
}
