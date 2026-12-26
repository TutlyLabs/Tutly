import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type {
  CannotSignIn,
  Everybody,
  EverybodyInput,
} from "../../schemas/people";
import { toPage } from "../../schemas/common";

type Row = Everybody["items"][number];

const MOST = 5000;

/**
 * How the account `u` signs in. A first password that nobody has used counts
 * as `temporary`, also after it has run out.
 */
export const PASSWORD_STATE = Prisma.sql`case
  when u."oneTimePasswordUntil" is not null then 'temporary'
  when exists (select 1 from account a where a."userId" = u.id) then 'own'
  else 'none'
end`;

/** Everybody an instructor looks after. Admins are managed elsewhere. */
const inCollege = (organizationId: string) => Prisma.sql`
  u."organizationId" = ${organizationId}
  and u.role in ('STUDENT', 'MENTOR', 'INSTRUCTOR')`;

/** With or without a course. */
export async function everybody(
  db: Db,
  organizationId: string,
  { group, search, page, limit }: EverybodyInput,
): Promise<Everybody> {
  const inGroup = {
    all: Prisma.sql`true`,
    mentors: Prisma.sql`role = 'MENTOR'`,
    withoutCourse: Prisma.sql`"courseIds" is null and role <> 'INSTRUCTOR'`,
    cannotSignIn: Prisma.sql`not "isDisabled" and password <> 'own'`,
  };
  const people = Prisma.sql`
    people as (
      select u.id, u.username, u.name, u.image, u.role::text as role,
        u."lastSeen" as "lastHere", u."disabledAt" is not null as "isDisabled",
        ${PASSWORD_STATE} as password,
        (
          select array_agg(distinct e."courseId") from "EnrolledUsers" e
          where e.username = u.username and e."courseId" is not null
        ) as "courseIds"
      from "User" u where ${inCollege(organizationId)}
    )`;
  const listed = Prisma.sql`${inGroup[group]} and ${
    search
      ? Prisma.sql`(strpos(lower(name), lower(${search})) > 0
          or strpos(lower(username), lower(${search})) > 0)`
      : Prisma.sql`true`
  }`;
  const [rows, [counts]] = await Promise.all([
    db.$queryRaw<
      (Row["person"] &
        Pick<Row, "role" | "lastHere" | "isDisabled"> & {
          courseIds: string[] | null;
        })[]
    >`
      with ${people}
      select id, username, name, image, role, "lastHere", "isDisabled",
        "courseIds"
      from people where ${listed}
      order by lower(name), username
      limit ${limit} offset ${(page - 1) * limit}`,
    db.$queryRaw<(Everybody["counts"] & { total: number })[]>`
      with ${people}
      select count(*)::int as "all",
        (count(*) filter (where ${inGroup.mentors}))::int as mentors,
        (count(*) filter (where ${inGroup.withoutCourse}))::int
          as "withoutCourse",
        (count(*) filter (where ${inGroup.cannotSignIn}))::int
          as "cannotSignIn",
        (count(*) filter (where ${listed}))::int as total
      from people`,
  ]);
  const courses = await db.course.findMany({
    where: { id: { in: rows.flatMap(({ courseIds }) => courseIds ?? []) } },
    select: { id: true, title: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  const { total, ...byGroup } = counts!;
  return {
    ...toPage(
      rows.map(({ courseIds, role, lastHere, isDisabled, ...person }) => ({
        person,
        role,
        lastHere,
        isDisabled,
        courses: courses.filter(({ id }) => courseIds?.includes(id)),
      })),
      total,
      { page, limit },
    ),
    counts: byGroup,
  };
}

/** The same people as in the group of that name, all at once. */
export async function cannotSignIn(
  db: Db,
  organizationId: string,
  courseId: string | undefined,
): Promise<CannotSignIn> {
  const rows = await db.$queryRaw<(Row["person"] & { hasUnused: boolean })[]>`
    select u.id, u.username, u.name, u.image,
      u."oneTimePasswordUntil" is not null as "hasUnused"
    from "User" u
    where ${inCollege(organizationId)} and u."disabledAt" is null
      and ${PASSWORD_STATE} <> 'own' ${
        courseId
          ? Prisma.sql`and exists (
              select 1 from "EnrolledUsers" e
              where e.username = u.username and e."courseId" = ${courseId}
            )`
          : Prisma.empty
      }
    order by lower(u.name), u.username limit ${MOST}`;
  return rows.map(({ hasUnused, ...person }) => ({ person, hasUnused }));
}
