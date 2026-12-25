import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { PaginationInput } from "../schemas/common";
import { toPage } from "../schemas/common";

export interface RankingScope {
  courseId: string;
  /** Limits the board to one mentor's group. */
  mentorUsername?: string;
  /** Student boards stay in the viewer's organisation and skip assignments without a class. */
  viewer?: Pick<SessionUser, "username" | "organizationId">;
}

export interface RankedStudent {
  userId: string;
  name: string;
  username: string;
  image: string | null;
  totalPoints: number;
  pointsSince: number;
  rank: number;
}

type RankedRow = RankedStudent & { total: number };

function scoredSubmissions(scopes: Array<RankingScope>) {
  const conditions = scopes.map(({ courseId, mentorUsername, viewer }) => {
    const parts = [Prisma.sql`e."courseId" = ${courseId}`];
    if (mentorUsername !== undefined) {
      parts.push(Prisma.sql`e."mentorUsername" = ${mentorUsername}`);
    }
    if (viewer) {
      parts.push(
        viewer.organizationId
          ? Prisma.sql`u."organizationId" = ${viewer.organizationId}`
          : Prisma.sql`u.username = ${viewer.username}`,
        Prisma.sql`exists (
          select 1 from "Attachment" a
          join "Class" c on c.id = a."classId"
          where a.id = s."attachmentId" and c."courseId" = e."courseId"
        )`,
      );
    }
    return Prisma.sql`(${Prisma.join(parts, " and ")})`;
  });

  return Prisma.sql`
    from "EnrolledUsers" e
    join "User" u on u.username = e.username
    join submission s on s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
    join "Point" p on p."submissionId" = s.id
    where (${Prisma.join(conditions, " or ")})`;
}

/** Rank 1 is always read because every row carries the total. */
function readRanking(
  db: Db,
  scope: RankingScope,
  rows: Prisma.Sql,
  since?: Date,
) {
  const pointsSince = since
    ? Prisma.sql`coalesce(sum(p.score) filter (where p."createdAt" >= ${since}), 0)`
    : Prisma.sql`0`;

  return db.$queryRaw<Array<RankedRow>>`
    with totals as (
      select u.id as "userId", u.name, u.username, u.image,
        sum(p.score)::int as "totalPoints", (${pointsSince})::int as "pointsSince"
      ${scoredSubmissions([scope])}
      group by u.id
      having sum(p.score) > 0
    ), ranked as (
      select *,
        (row_number() over (order by "totalPoints" desc, username))::int as rank,
        (count(*) over ())::int as total
      from totals
    )
    select * from ranked where rank = 1 or (${rows}) order by rank`;
}

const toStudent = (row: RankedRow): RankedStudent => ({
  userId: row.userId,
  name: row.name,
  username: row.username,
  image: row.image,
  totalPoints: row.totalPoints,
  pointsSince: row.pointsSince,
  rank: row.rank,
});

export async function getRankingPage(
  db: Db,
  scope: RankingScope,
  pagination: PaginationInput,
) {
  const offset = (pagination.page - 1) * pagination.limit;
  const rows = await readRanking(
    db,
    scope,
    Prisma.sql`rank > ${offset} and rank <= ${offset + pagination.limit}`,
  );
  return toPage(
    rows.filter((row) => row.rank > offset).map(toStudent),
    rows[0]?.total ?? 0,
    pagination,
  );
}

/** The top three plus the students directly around `username`. */
export async function getStanding(
  db: Db,
  scope: RankingScope,
  username: string,
  since: Date,
) {
  const rows = await readRanking(
    db,
    scope,
    Prisma.sql`rank <= 3 or abs(rank - (
      select rank from ranked where username = ${username}
    )) <= 1`,
    since,
  );
  const students = rows.map(toStudent);
  const me = students.find((student) => student.username === username) ?? null;
  return {
    total: rows[0]?.total ?? 0,
    top: students.filter((student) => student.rank <= 3),
    neighbours: me
      ? students.filter((student) => Math.abs(student.rank - me.rank) <= 1)
      : [],
    me,
  };
}

/**
 * One row per student, course and mentor in the shape the first leaderboard
 * clients sum up themselves. Installed apps still call it.
 */
export async function getLegacyTotals(db: Db, scopes: Array<RankingScope>) {
  if (scopes.length === 0) return [];
  return db.$queryRaw<
    Array<{
      id: string;
      courseId: string;
      mentorUsername: string | null;
      userId: string;
      name: string;
      username: string;
      image: string | null;
      totalPoints: number;
      submissionDate: Date;
    }>
  >`
    select min(s.id) as id, e."courseId", e."mentorUsername",
      u.id as "userId", u.name, u.username, u.image,
      sum(p.score)::int as "totalPoints", max(s."submissionDate") as "submissionDate"
    ${scoredSubmissions(scopes)}
    group by u.id, e."courseId", e."mentorUsername"
    order by "totalPoints" desc, u.username`;
}
