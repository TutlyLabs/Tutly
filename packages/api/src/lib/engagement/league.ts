import type { Db } from "@tutly/db";
import type { WeekKey } from "@tutly/utils/engagement";
import { Prisma } from "@tutly/db/client";
import {
  addDays,
  dayKeyOf,
  daysOfWeek,
  endOfWeek,
  LEAGUE,
  openTiers,
  placesMovingUp,
  startOfDay,
  termStartOf,
  weekKeyOf,
} from "@tutly/utils/engagement";

import type { Player } from "./league-groups";
import type { Tx } from "./ledger";
import type { Reach } from "./reach";
import { addPlayers } from "./league-groups";
import { CLOSE_AFTER_MS, isInResult, isInWeek } from "./ledger";
import { inReachSql, isNowhere, reachOf } from "./reach";

/** The week that points join now: last week until it can be closed. */
export const leagueWeekOf = (now: Date): WeekKey =>
  weekKeyOf(new Date(now.getTime() - CLOSE_AFTER_MS));

/** Joining and closing change who is in which group and tier, one at a time. */
const withLeague = <T>(
  db: Db,
  organizationId: string,
  work: (tx: Tx) => Promise<T>,
): Promise<T> =>
  db.$transaction(
    async (tx) => {
      await tx.$executeRaw`
        select pg_advisory_xact_lock(
          hashtextextended(${`league:${organizationId}`}, 0)
        )`;
      return work(tx);
    },
    { maxWait: 15_000, timeout: 30_000 },
  );

export const leagueReach = async (
  db: Pick<Tx, "featureFlag">,
  organizationId: string,
): Promise<Reach> =>
  (await reachOf(db, organizationId, ["engagement.league"]))[
    "engagement.league"
  ];

/** True in a week that is all holidays for the whole college. */
export async function isLeaguePaused(
  db: Pick<Tx, "holidays">,
  organizationId: string,
  week: WeekKey,
): Promise<boolean> {
  const holidays = await db.holidays.findMany({
    where: {
      courseId: null,
      OR: [{ organizationId: null }, { organizationId }],
      startDate: { lt: endOfWeek(week) },
      endDate: { gte: startOfDay(week) },
    },
    select: { startDate: true, endDate: true },
  });
  return daysOfWeek(week).every((day) =>
    holidays.some(
      ({ startDate, endDate }) =>
        dayKeyOf(startDate) <= day && day <= dayKeyOf(endDate),
    ),
  );
}

/**
 * Where players stood before a week: the highest tier of this term, and points
 * of the last weeks. Finished results only, so it cannot change during a week
 * and attendance that arrives late does not count.
 */
const strengthSql = (before: WeekKey) => Prisma.sql`
  select "userId", max(tier + "movedUp"::int)::int as tier,
    coalesce(sum("finalPoints") filter (
      where "weekKey" >= ${addDays(before, -7 * LEAGUE.recentWeeks)}
    ), 0)::int as recent
  from "LeagueMember"
  where "weekKey" >= ${termStartOf(before)} and "weekKey" < ${before}
  group by 1`;

/** The tier a student has reached this term. */
export async function tierOfStudent(
  db: Pick<Tx, "$queryRaw">,
  userId: string,
  week: WeekKey,
): Promise<number> {
  const [held] = await db.$queryRaw<{ tier: number }[]>`
    select tier from (${strengthSql(week)}) held where "userId" = ${userId}`;
  return held?.tier ?? 1;
}

/** Finished weeks in a row with enough players, up to and with the last one. */
interface Opening {
  /** The first week with a visible league, or `null` while it is closed. */
  opensOn: WeekKey | null;
  goodWeeks: number;
}

/** An open league stays open, so each college is only worked out once. */
const opened = new Map<string, WeekKey>();

/**
 * Until a college has enough players for two weeks in a row, its league runs
 * unseen: students still join and weeks still close, which is what is counted.
 */
export async function openingOf(
  db: Pick<Tx, "leagueMember">,
  organizationId: string,
  week: WeekKey,
): Promise<Opening> {
  const known = opened.get(organizationId);
  if (known && known <= week)
    return { opensOn: known, goodWeeks: LEAGUE.opensAfterWeeks };
  const good = await db.leagueMember.groupBy({
    by: ["weekKey"],
    where: { organizationId, weekKey: { lt: week }, finalPoints: { gt: 0 } },
    having: { userId: { _count: { gte: LEAGUE.opensWithPlayers } } },
    orderBy: { weekKey: "asc" },
  });
  let inARow = 0;
  let last: WeekKey | null = null;
  for (const { weekKey } of good) {
    inARow = last && addDays(last, 7) === weekKey ? inARow + 1 : 1;
    last = weekKey;
    if (inARow >= LEAGUE.opensAfterWeeks) {
      const opensOn = addDays(weekKey, 7);
      opened.set(organizationId, opensOn);
      return { opensOn, goodWeeks: inARow };
    }
  }
  const isRunning = last === addDays(week, -7);
  return { opensOn: null, goodWeeks: isRunning ? inARow : 0 };
}

/** How many played the week before. */
const playersBefore = (
  db: Pick<Tx, "leagueMember">,
  organizationId: string,
  week: WeekKey,
) =>
  db.leagueMember.count({
    where: { organizationId, weekKey: addDays(week, -7) },
  });

/** Nobody moves down, so a tier that someone holds stays open. */
export async function openTiersIn(
  db: Pick<Tx, "leagueMember" | "$queryRaw">,
  organizationId: string,
  week: WeekKey,
): Promise<number> {
  const [players, [highest]] = await Promise.all([
    playersBefore(db, organizationId, week),
    db.$queryRaw<{ tier: number | null }[]>`
      select max(tier + "movedUp"::int)::int as tier from "LeagueMember"
      where "organizationId" = ${organizationId}
        and "weekKey" >= ${termStartOf(week)} and "weekKey" < ${week}`,
  ]);
  return Math.max(openTiers(players), highest?.tier ?? 1);
}

const mayPlaySql = (organizationId: string, reach: Reach) => Prisma.sql`
  u.role = 'STUDENT' and u."disabledAt" is null
  and u."organizationId" = ${organizationId}
  and exists (
    select 1 from "EnrolledUsers" e
    where e.username = u.username
      and ${inReachSql(Prisma.sql`e."courseId"`, reach)}
  )`;

/** Which of these students have points this week and no group yet. */
const newcomersOf = (
  tx: Tx,
  organizationId: string,
  reach: Reach,
  week: WeekKey,
  userIds: readonly string[],
) => tx.$queryRaw<Player[]>`
  select u.id as "userId", coalesce(held.tier, 1) as tier,
    coalesce(held.recent, 0) as recent, md5(u.id || ${week}) as lot
  from "User" u
  left join (${strengthSql(week)}) held on held."userId" = u.id
  where u.id = any(${userIds}::text[])
    and ${mayPlaySql(organizationId, reach)}
    and (
      select sum(p.points) from "PointEvent" p
      where p."userId" = u.id and ${isInWeek(Prisma.sql`p.day`, week)}
    ) > 0
    and not exists (
      select 1 from "LeagueMember" m
      where m."userId" = u.id and m."weekKey" = ${week}
    )
  order by lot`;

const playersOf = (tx: Tx, organizationId: string, week: WeekKey) =>
  tx.$queryRaw<(Player & { group: number })[]>`
    select m."userId", m.tier, m."group", coalesce(held.recent, 0) as recent,
      md5(m."userId" || ${week}) as lot
    from "LeagueMember" m
    left join (${strengthSql(week)}) held on held."userId" = m."userId"
    where m."organizationId" = ${organizationId} and m."weekKey" = ${week}`;

/** Puts those of these students who have points this week into a group. */
export async function joinLeague(
  db: Db,
  organizationId: string,
  now: Date,
  userIds: readonly string[],
): Promise<void> {
  const week = leagueWeekOf(now);
  // Most acts are of students who have joined, and those need no lock.
  const joined = await db.leagueMember.findMany({
    where: { weekKey: week, userId: { in: [...userIds] } },
    select: { userId: true },
  });
  if (joined.length === new Set(userIds).size) return;
  const reach = await leagueReach(db, organizationId);
  if (isNowhere(reach)) return;
  const where = { organizationId, weekKey: week };
  if ((await db.leagueMember.count({ where })) === 0) {
    if (await isLeaguePaused(db, organizationId, week)) return;
    // Who moved up last week decides the tiers of this one.
    await closeWeeks(db, now, organizationId);
  }

  await withLeague(db, organizationId, async (tx) => {
    const newcomers = await newcomersOf(
      tx,
      organizationId,
      reach,
      week,
      userIds,
    );
    if (newcomers.length === 0) return;
    const current = await playersOf(tx, organizationId, week);
    const before = new Map(current.map((one) => [one.userId, one.group]));
    const groups = [...new Set(before.values())].map((number) => ({
      number,
      players: current.filter((one) => one.group === number),
    }));
    for (const { number, players } of addPlayers(groups, newcomers)) {
      const moved = players.filter(
        ({ userId }) => before.has(userId) && before.get(userId) !== number,
      );
      if (moved.length > 0) {
        await tx.leagueMember.updateMany({
          where: { ...where, userId: { in: moved.map((one) => one.userId) } },
          data: { group: number },
        });
      }
      await tx.leagueMember.createMany({
        data: players
          .filter(({ userId }) => !before.has(userId))
          .map(({ userId, tier }) => ({
            ...where,
            userId,
            tier,
            group: number,
          })),
      });
    }
  });
}

const PAGE = 200;

/** Everyone in the college who has points this week, in small steps. */
export async function joinEveryone(
  db: Db,
  organizationId: string,
  now: Date,
): Promise<void> {
  const week = leagueWeekOf(now);
  let after = "";
  for (;;) {
    const page = await db.user.findMany({
      where: {
        id: { gt: after },
        organizationId,
        role: "STUDENT",
        pointEvents: { some: { day: { gte: week, lte: addDays(week, 6) } } },
        leagueMemberships: { none: { weekKey: week } },
      },
      orderBy: { id: "asc" },
      take: PAGE,
      select: { id: true },
    });
    const [last] = page.slice(-1);
    if (!last) return;
    after = last.id;
    await joinLeague(
      db,
      organizationId,
      now,
      page.map((user) => user.id),
    );
  }
}

interface GroupKey {
  organizationId: string;
  weekKey: WeekKey;
  group: number;
}

/**
 * Fixes the result of every finished week, oldest first. Each group closes as a
 * whole and only once, so two runs at the same time cannot differ.
 */
export async function closeWeeks(
  db: Db,
  now: Date,
  organizationId?: string,
): Promise<number> {
  const finished = await db.leagueMember.findMany({
    where: {
      finalPoints: null,
      weekKey: { lt: leagueWeekOf(now) },
      ...(organizationId ? { organizationId } : {}),
    },
    distinct: ["organizationId", "weekKey", "group"],
    orderBy: [{ weekKey: "asc" }, { organizationId: "asc" }, { group: "asc" }],
    select: { organizationId: true, weekKey: true, group: true },
  });
  let closed = 0;
  for (const group of finished) if (await closeGroup(db, group)) closed += 1;
  return closed;
}

const closeGroup = (db: Db, key: GroupKey): Promise<boolean> =>
  withLeague(db, key.organizationId, async (tx) => {
    const { organizationId, weekKey, group } = key;
    if (
      (await tx.leagueMember.count({
        where: { ...key, finalPoints: null },
      })) === 0
    )
      return false;
    const [[result], tiers, { opensOn }] = await Promise.all([
      tx.$queryRaw<{ ranked: number }[]>`
        with earned as (
          select m."userId", greatest(0, coalesce(sum(p.points), 0))::int as points,
            u."disabledAt" is null
              and not coalesce(s."hiddenFromRankings", false) as listed
          from "LeagueMember" m
          join "User" u on u.id = m."userId"
          left join "Profile" s on s."userId" = m."userId"
          left join "PointEvent" p
            on p."userId" = m."userId"
            and ${isInWeek(Prisma.sql`p.day`, weekKey)}
            and ${isInResult(Prisma.sql`p."createdAt"`, weekKey)}
          where m."organizationId" = ${organizationId}
            and m."weekKey" = ${weekKey} and m."group" = ${group}
          group by m."userId", u.id, s.id
        ), placed as (
          select "userId", rank() over (order by points desc)::int as place,
            count(*) over () as ranked
          from earned where listed and points > 0
        ), result as (
          update "LeagueMember" m set "finalPoints" = earned.points,
            "finalPlace" = case
              when placed.ranked >= ${LEAGUE.minRanked} then placed.place end
          from earned left join placed using ("userId")
          where m."userId" = earned."userId" and m."weekKey" = ${weekKey}
          returning m."finalPlace"
        )
        select count("finalPlace")::int as ranked from result`,
      openTiersIn(tx, organizationId, weekKey),
      openingOf(tx, organizationId, weekKey),
    ]);
    if (!opensOn) return true;
    await tx.leagueMember.updateMany({
      where: {
        ...key,
        finalPlace: { lte: placesMovingUp(result?.ranked ?? 0) },
        tier: { lt: tiers },
      },
      data: { movedUp: true },
    });
    return true;
  });
