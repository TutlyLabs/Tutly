import type { Db } from "@tutly/db";
import type { WeekKey } from "@tutly/utils/engagement";
import { Prisma } from "@tutly/db/client";
import {
  addDays,
  dayKeyOf,
  endOfWeek,
  LEAGUE,
  placesMovingUp,
  startOfDay,
  tierName,
} from "@tutly/utils/engagement";

import {
  isLeaguePaused,
  joinLeague,
  leagueWeekOf,
  openingOf,
  openTiersIn,
  tierOfStudent,
} from "./league";
import { isInWeek, pointsOf, recordedBefore } from "./ledger";

interface Viewer {
  id: string;
  organizationId: string | null;
}

const tierOf = (level: number) => ({ level, name: tierName(level) });

const nextTierOf = (level: number, open: number) =>
  level < open ? tierOf(level + 1) : null;

interface Shown {
  place: number;
  name: string;
  image: string | null;
  nickname: string | null;
  points: number;
  userId: string;
}

/** A nickname replaces everything that could tell who is behind it. */
export const toRankRow = (row: Shown, viewerId: string) => ({
  // The account's id would undo the nickname.
  key: row.nickname ?? row.userId,
  place: row.place,
  name: row.nickname ?? row.name,
  image: row.nickname ? null : row.image,
  points: row.points,
  isMe: row.userId === viewerId,
  student: null,
});

type MemberRow = Shown & { tier: number; placeBefore: number | null };

interface GroupKey {
  organizationId: string;
  weekKey: WeekKey;
  group: number;
}

/** Everyone in a group who has points and is not hidden, in order. */
const standingOf = (
  db: Db,
  { organizationId, weekKey, group }: GroupKey,
  now: Date,
) => db.$queryRaw<MemberRow[]>`
  with earned as (
    select m."userId", m.tier, u.name, u.image, s.nickname,
      coalesce(sum(p.points), 0)::int as points,
      coalesce(sum(p.points) filter (
        where ${recordedBefore(Prisma.sql`p."createdAt"`, startOfDay(dayKeyOf(now)))}
      ), 0)::int as before
    from "LeagueMember" m
    join "User" u on u.id = m."userId" and u."disabledAt" is null
    left join "Profile" s on s."userId" = m."userId"
    left join "PointEvent" p
      on p."userId" = m."userId" and ${isInWeek(Prisma.sql`p.day`, weekKey)}
    where m."organizationId" = ${organizationId}
      and m."weekKey" = ${weekKey} and m."group" = ${group}
      and not coalesce(s."hiddenFromRankings", false)
    group by m."userId", m.tier, u.id, s.id
  )
  select *, rank() over (order by points desc)::int as place,
    case when before > 0 then rank() over (order by before desc)::int end
      as "placeBefore"
  from earned where points > 0
  order by place, coalesce(nickname, name), "userId"`;

/** Points still missing to share the place of the row at `index`. */
const missing = (rows: MemberRow[], index: number, points: number) =>
  Math.max(0, (rows[index]?.points ?? points) - points);

export async function currentLeague(db: Db, viewer: Viewer, now: Date) {
  const week = leagueWeekOf(now);
  const { organizationId } = viewer;
  const base = { weekKey: week, endsAt: endOfWeek(week) };
  const load = () =>
    db.leagueMember.findUnique({
      where: { userId_weekKey: { userId: viewer.id, weekKey: week } },
    });

  const [{ thisWeek: points }, settings, found] = await Promise.all([
    pointsOf(db, viewer.id, week),
    db.profile.findUnique({
      where: { userId: viewer.id },
      select: { hiddenFromRankings: true },
    }),
    load(),
  ]);
  let member = found;
  if (!member && points > 0 && organizationId) {
    // Normally done when the points were earned; this repairs a lost act.
    await joinLeague(db, organizationId, now, [viewer.id]);
    member = await load();
  }
  const [level, open, opening] = await Promise.all([
    member?.tier ?? tierOfStudent(db, viewer.id, week),
    organizationId ? openTiersIn(db, organizationId, week) : 1,
    organizationId ? openingOf(db, organizationId, week) : null,
  ]);
  const summary = {
    ...base,
    points,
    tier: tierOf(level),
    nextTier: nextTierOf(level, open),
  };

  if (!opening?.opensOn) {
    return {
      ...summary,
      status: "NOT_OPEN" as const,
      goodWeeks: opening?.goodWeeks ?? 0,
      neededWeeks: LEAGUE.opensAfterWeeks,
      neededPlayers: LEAGUE.opensWithPlayers,
    };
  }
  if (!member || points <= 0) {
    const isPaused =
      organizationId !== null &&
      (await isLeaguePaused(db, organizationId, week));
    const status = isPaused ? ("PAUSED" as const) : ("NOT_JOINED" as const);
    return { ...summary, status };
  }
  if (settings?.hiddenFromRankings)
    return { ...summary, status: "HIDDEN" as const };

  const rows = await standingOf(db, member, now);
  const mine = rows.find((row) => row.userId === viewer.id);
  if (!mine || rows.length < LEAGUE.minRanked) {
    return {
      ...summary,
      status: "TOO_FEW" as const,
      joined: rows.length,
      needed: LEAGUE.minRanked,
    };
  }
  const movingUp = placesMovingUp(rows.length);
  const movementOf = (row: MemberRow) =>
    row.placeBefore === null ? null : row.placeBefore - row.place;
  return {
    ...summary,
    status: "JOINED" as const,
    standing: {
      movingUp,
      me: {
        place: mine.place,
        movement: movementOf(mine),
        toNextPlace:
          mine.place === 1 ? null : missing(rows, mine.place - 2, points),
        toMoveUp:
          summary.nextTier && movingUp > 0
            ? missing(rows, movingUp - 1, points)
            : null,
      },
      rows: rows.map((row) => ({
        ...toRankRow(row, viewer.id),
        tier: tierOf(row.tier),
        movement: movementOf(row),
      })),
    },
  };
}

const resultSelect = {
  organizationId: true,
  weekKey: true,
  group: true,
  tier: true,
  finalPlace: true,
  finalPoints: true,
  movedUp: true,
  resultSeenAt: true,
} as const;

const nameOf = ({ weekKey, group }: { weekKey: WeekKey; group: number }) =>
  `${weekKey} ${group}`;

/** How many were ranked in each of these groups. */
async function sizesOf(db: Db, groups: readonly GroupKey[]) {
  if (groups.length === 0) return new Map<string, number>();
  const sizes = await db.leagueMember.groupBy({
    by: ["weekKey", "group"],
    where: {
      OR: groups.map(({ organizationId, weekKey, group }) => ({
        organizationId,
        weekKey,
        group,
      })),
      finalPlace: { not: null },
    },
    _count: true,
  });
  return new Map(sizes.map((size) => [nameOf(size), size._count]));
}

interface FinishedWeek extends GroupKey {
  tier: number;
  finalPlace: number | null;
  finalPoints: number | null;
  movedUp: boolean;
}

const toResult = (row: FinishedWeek, sizes: Map<string, number>) => ({
  weekKey: row.weekKey,
  tier: tierOf(row.tier),
  /** `null` when hidden, or when too few took part. */
  place: row.finalPlace,
  points: row.finalPoints ?? 0,
  groupSize: sizes.get(nameOf(row)) ?? 0,
  movedUpTo: row.movedUp ? tierOf(row.tier + 1) : null,
});

const isOpenIn = async (db: Db, viewer: Viewer, week: WeekKey) =>
  viewer.organizationId !== null &&
  (await openingOf(db, viewer.organizationId, week)).opensOn !== null;

/** Last week's result, once that week is closed. */
export async function lastResult(db: Db, viewer: Viewer, now: Date) {
  const weekKey = addDays(leagueWeekOf(now), -7);
  if (!(await isOpenIn(db, viewer, weekKey))) return null;
  const member = await db.leagueMember.findFirst({
    where: { userId: viewer.id, weekKey, finalPoints: { not: null } },
    select: resultSelect,
  });
  if (!member) return null;
  const { organizationId, group } = member;
  const [sizes, top] = await Promise.all([
    sizesOf(db, [member]),
    db.leagueMember.findMany({
      where: {
        organizationId,
        weekKey,
        group,
        finalPlace: { lte: 3 },
        user: {
          disabledAt: null,
          NOT: { profile: { hiddenFromRankings: true } },
        },
      },
      orderBy: [{ finalPlace: "asc" }, { userId: "asc" }],
      take: 3,
      select: {
        ...resultSelect,
        user: {
          select: {
            id: true,
            name: true,
            image: true,
            profile: { select: { nickname: true } },
          },
        },
      },
    }),
  ]);
  return {
    result: toResult(member, sizes),
    podium: top.map(({ finalPlace, finalPoints, tier, user }) => ({
      ...toRankRow(
        {
          userId: user.id,
          name: user.name,
          image: user.image,
          nickname: user.profile?.nickname ?? null,
          place: finalPlace ?? 0,
          points: finalPoints ?? 0,
        },
        viewer.id,
      ),
      tier: tierOf(tier),
      movement: null,
    })),
    isSeen: member.resultSeenAt !== null,
  };
}

export async function leagueHistory(
  db: Db,
  { id: userId, organizationId }: Viewer,
  { cursor, limit }: { cursor?: string; limit: number },
  now: Date,
) {
  const opening = organizationId
    ? await openingOf(db, organizationId, leagueWeekOf(now))
    : null;
  if (!opening?.opensOn) return { items: [], nextCursor: null };
  const rows = await db.leagueMember.findMany({
    where: {
      userId,
      weekKey: { gte: opening.opensOn },
      finalPoints: { not: null },
    },
    orderBy: { weekKey: "desc" },
    ...(cursor
      ? {
          cursor: { userId_weekKey: { userId, weekKey: cursor } },
          skip: 1,
        }
      : {}),
    take: limit + 1,
    select: resultSelect,
  });
  const items = rows.slice(0, limit);
  const sizes = await sizesOf(db, items);
  return {
    items: items.map((row) => toResult(row, sizes)),
    nextCursor:
      rows.length > limit ? (items[items.length - 1]?.weekKey ?? null) : null,
  };
}
