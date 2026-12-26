import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { Everybody, EverybodyInput } from "../../schemas/people";
import { toPage } from "../../schemas/common";
import { matches } from "./course";

type Row = Everybody["items"][number];

/** Everybody of a college, with or without a course. Admins manage admins. */
export async function everybody(
  db: Db,
  organizationId: string,
  { group, search, page, limit }: EverybodyInput,
): Promise<Everybody> {
  const inGroup = {
    all: Prisma.sql`true`,
    mentors: Prisma.sql`role = 'MENTOR'`,
    withoutCourse: Prisma.sql`"courseIds" is null and role <> 'INSTRUCTOR'`,
  };
  const people = Prisma.sql`
    people as (
      select u.id, u.username, u.name, u.image, u.role::text as role,
        u."lastSeen" as "lastHere", u."disabledAt" is not null as "isDisabled",
        (
          select array_agg(distinct e."courseId") from "EnrolledUsers" e
          where e.username = u.username and e."courseId" is not null
        ) as "courseIds"
      from "User" u
      where u."organizationId" = ${organizationId}
        and u.role in ('STUDENT', 'MENTOR', 'INSTRUCTOR')
    )`;
  const listed = Prisma.sql`${inGroup[group]} and ${matches(search)}`;
  const [rows, [counts]] = await Promise.all([
    db.$queryRaw<
      (Row["person"] &
        Pick<Row, "role" | "lastHere" | "isDisabled"> & {
          courseIds: string[] | null;
        })[]
    >`
      with ${people}
      select * from people where ${listed}
      order by lower(name), username
      limit ${limit} offset ${(page - 1) * limit}`,
    db.$queryRaw<(Everybody["counts"] & { total: number })[]>`
      with ${people}
      select count(*)::int as "all",
        (count(*) filter (where ${inGroup.mentors}))::int as mentors,
        (count(*) filter (where ${inGroup.withoutCourse}))::int
          as "withoutCourse",
        (count(*) filter (where ${listed}))::int as total
      from people`,
  ]);
  const courses = await db.course.findMany({
    where: { id: { in: [...new Set(rows.flatMap((r) => r.courseIds ?? []))] } },
    select: { id: true, title: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  const { total = 0, ...byGroup } = counts ?? {
    ...{ all: 0, mentors: 0, withoutCourse: 0 },
  };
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
