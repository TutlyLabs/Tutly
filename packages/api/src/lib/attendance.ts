import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { PaginationInput } from "../schemas/common";
import { toPage } from "../schemas/common";
import { IS_EARLY } from "./attendance-history";

/** Shorter visits than this are listed as short. */
const SHORT_MINUTES = 60;

export const ROSTER_FILTERS = {
  all: Prisma.sql`true`,
  present: Prisma.sql`status = 'present'`,
  attended: Prisma.sql`status in ('present', 'below')`,
  below: Prisma.sql`status = 'below'`,
  missing: Prisma.sql`status = 'missing'`,
  away: Prisma.sql`status in ('absent', 'missing')`,
  absent: Prisma.sql`status <> 'present'`,
  short: Prisma.sql`"attendedDuration" > 0 and "attendedDuration" < ${SHORT_MINUTES}`,
} as const;

export const ROSTER_SORTS = {
  username: Prisma.sql`username`,
  name: Prisma.sql`lower(name), username`,
  duration: Prisma.sql`"attendedDuration" desc nulls last, username`,
  mentor: Prisma.sql`"mentorUsername" nulls first, username`,
} as const;

/** `missed`: most classes missed in a row first. */
export type RosterSort = keyof typeof ROSTER_SORTS | "missed";

export interface RosterScope {
  classId: string;
  courseId: string;
  /** Limits the roster to one mentor's students. */
  mentorUsername?: string;
}

export interface RosterRow {
  /** Of the record. */
  id: string | null;
  userId: string;
  username: string;
  name: string;
  image: string | null;
  email: string | null;
  mentorUsername: string | null;
  attended: boolean;
  attendedDuration: number | null;
  data: Array<Prisma.JsonValue>;
  createdAt: Date | null;
  updatedAt: Date | null;
}

/**
 * One row per student of the course, with or without a record in the class.
 * Someone who left the course is not listed. `status` is present, below
 * (attended, but not long enough), absent (recorded without any time, or staff
 * said so) or missing (no record).
 */
function rosterCte(scope: RosterScope, search?: string) {
  const mentees = scope.mentorUsername
    ? Prisma.sql`and e."mentorUsername" = ${scope.mentorUsername}`
    : Prisma.empty;
  const enrolment = Prisma.sql`
    select e."mentorUsername" from "EnrolledUsers" e
    where e.username = u.username and e."courseId" = ${scope.courseId} ${mentees}
    order by e."createdAt", e.id limit 1`;
  const pattern = `%${search?.replace(/[\\%_]/g, "\\$&")}%`;
  const matches = search
    ? Prisma.sql`where name ilike ${pattern} or username ilike ${pattern} or email ilike ${pattern}`
    : Prisma.empty;

  return Prisma.sql`
    roster as (
      select * from (
        select r.id, u.id as "userId", u.username, u.name, u.image, u.email, own."mentorUsername",
          coalesce(r.attended, false) as attended, r."attendedDuration",
          coalesce(r.data, '{}') as data, r."createdAt", r."updatedAt",
          case
            when r.id is null then 'missing'
            when r.attended then 'present'
            when ${IS_EARLY} then 'below'
            else 'absent'
          end as status
        from "User" u
        left join "Attendance" r
          on r.username = u.username and r."classId" = ${scope.classId}
        join lateral (${enrolment}) own on true
        where u.role = 'STUDENT' and u.username in (
          select e.username from "EnrolledUsers" e
          where e."courseId" = ${scope.courseId} ${mentees}
        )
      ) people
      ${matches}
    )`;
}

export function readRoster(db: Db, scope: RosterScope) {
  return db.$queryRaw<Array<RosterRow>>`
    with ${rosterCte(scope)}
    select * from roster order by username`;
}

export interface RosterInput extends PaginationInput {
  filter: keyof typeof ROSTER_FILTERS;
  sort: keyof typeof ROSTER_SORTS;
  /** Usernames in the order to use instead of `sort`. */
  order?: string[];
  search?: string;
}

export async function getRosterPage(
  db: Db,
  scope: RosterScope,
  input: RosterInput,
) {
  const order = input.order
    ? Prisma.sql`array_position(${input.order}::text[], username), username`
    : Prisma.sql`status = 'missing',
        status = 'below' and ${input.filter === "attended"},
        ${ROSTER_SORTS[input.sort]}`;
  const [items, [count]] = await Promise.all([
    db.$queryRaw<Array<RosterRow>>`
      with ${rosterCte(scope, input.search)}
      select * from roster where ${ROSTER_FILTERS[input.filter]}
      order by ${order}
      limit ${input.limit} offset ${(input.page - 1) * input.limit}`,
    db.$queryRaw<Array<{ total: number }>>`
      with ${rosterCte(scope, input.search)}
      select count(*)::int as total from roster
      where ${ROSTER_FILTERS[input.filter]}`,
  ]);
  return toPage(items, count?.total ?? 0, input);
}

const count = (filter: Prisma.Sql) =>
  Prisma.sql`(count(*) filter (where ${filter}))::int`;

export async function getRosterSummary(
  db: Db,
  scope: RosterScope,
  search?: string,
) {
  const [row] = await db.$queryRaw<
    Array<{
      total: number;
      recorded: number;
      present: number;
      attended: number;
      below: number;
      missing: number;
      absent: number;
      short: number;
      enrolled: number;
    }>
  >`
    with ${rosterCte(scope, search)}
    select count(*)::int as total,
      ${count(Prisma.sql`id is not null`)} as recorded,
      ${count(ROSTER_FILTERS.present)} as present,
      ${count(ROSTER_FILTERS.attended)} as attended,
      ${count(ROSTER_FILTERS.below)} as below,
      ${count(ROSTER_FILTERS.missing)} as missing,
      ${count(ROSTER_FILTERS.absent)} as absent,
      ${count(ROSTER_FILTERS.short)} as short,
      (
        select count(distinct e.username)::int from "EnrolledUsers" e
        join "User" u on u.username = e.username and u.role = 'STUDENT'
        where e."courseId" = ${scope.courseId}
          ${
            scope.mentorUsername
              ? Prisma.sql`and e."mentorUsername" = ${scope.mentorUsername}`
              : Prisma.empty
          }
      ) as enrolled
    from roster`;
  return row!;
}

export const OVERALL_SORTS = {
  username: Prisma.sql`username`,
  name: Prisma.sql`lower(name)`,
  percentage: Prisma.sql`"classesAttended"`,
} as const;

type OverallRow = {
  username: string;
  name: string;
  mail: string | null;
  image: string | null;
  role: string;
  classesAttended: number;
};

/** Classes attended per student in the first course the viewer is enrolled in. */
async function getOverallScope(
  db: Db,
  viewer: Pick<SessionUser, "username" | "role" | "organizationId">,
) {
  const enrolment = await db.enrolledUsers.findFirst({
    where: {
      username: viewer.username,
      user: { organizationId: viewer.organizationId },
    },
    select: { courseId: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  if (!enrolment?.courseId) return null;
  const { courseId } = enrolment;
  const totalClasses = await db.class.count({ where: { courseId } });

  const students =
    viewer.role === "MENTOR"
      ? Prisma.sql`exists (
          select 1 from "EnrolledUsers" e
          where e.username = u.username and e."courseId" = ${courseId}
            and e."mentorUsername" = ${viewer.username}
        )`
      : Prisma.sql`u.role = 'STUDENT'`;
  const cte = Prisma.sql`
    overall as (
      select u.username, u.name, u.email as mail, u.image, u.role::text as role,
        a.attended as "classesAttended"
      from (
        select r.username, count(*)::int as attended
        from "Class" c join "Attendance" r on r."classId" = c.id and r.attended
        where c."courseId" = ${courseId}
        group by r.username
      ) a
      join "User" u on u.username = a.username
      where ${students}
    )`;
  const withPercentage = (row: OverallRow) => ({
    username: row.username,
    name: row.name,
    mail: row.mail,
    image: row.image,
    role: row.role,
    percentage: (row.classesAttended * 100) / totalClasses,
    classesAttended: row.classesAttended,
    totalClasses,
  });
  return { cte, totalClasses, withPercentage };
}

type Viewer = Parameters<typeof getOverallScope>[1];

export async function readOverallAttendance(db: Db, viewer: Viewer) {
  const scope = await getOverallScope(db, viewer);
  if (!scope) return [];
  const rows = await db.$queryRaw<Array<OverallRow>>`
    with ${scope.cte} select * from overall order by username`;
  return rows.map(scope.withPercentage);
}

export async function getOverallAttendancePage(
  db: Db,
  viewer: Viewer,
  input: PaginationInput & {
    search?: string;
    sort: keyof typeof OVERALL_SORTS;
    direction: "asc" | "desc";
  },
) {
  const scope = await getOverallScope(db, viewer);
  if (!scope) return { ...toPage([], 0, input), above75: 0 };

  const pattern = `%${input.search?.replace(/[\\%_]/g, "\\$&")}%`;
  const matches = input.search
    ? Prisma.sql`where name ilike ${pattern} or username ilike ${pattern} or mail ilike ${pattern}`
    : Prisma.empty;
  const [rows, [counts]] = await Promise.all([
    db.$queryRaw<Array<OverallRow>>`
      with ${scope.cte} select * from overall ${matches}
      order by ${OVERALL_SORTS[input.sort]} ${
        input.direction === "asc" ? Prisma.sql`asc` : Prisma.sql`desc`
      }, username
      limit ${input.limit} offset ${(input.page - 1) * input.limit}`,
    db.$queryRaw<Array<{ total: number; above75: number }>>`
      with ${scope.cte}
      select count(*)::int as total,
        (count(*) filter (
          where "classesAttended" * 100 >= 75 * ${scope.totalClasses}
        ))::int as above75
      from overall ${matches}`,
  ]);
  return {
    ...toPage(rows.map(scope.withPercentage), counts?.total ?? 0, input),
    above75: counts?.above75 ?? 0,
  };
}
