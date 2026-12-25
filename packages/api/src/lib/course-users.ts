import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import type { Role } from "@tutly/db/browser";
import { Prisma } from "@tutly/db/client";

import type { PaginationInput } from "../schemas/common";
import { toPage } from "../schemas/common";

export const courseUserTabs = [
  "enrolled",
  "not-enrolled",
  "mentors",
  "all",
] as const;
export const courseUserSorts = ["username", "role", "email"] as const;

type Tab = (typeof courseUserTabs)[number];
type Sort = (typeof courseUserSorts)[number];

const TAB: Record<Tab, Prisma.Sql> = {
  enrolled: Prisma.sql`enrolled`,
  "not-enrolled": Prisma.sql`not enrolled`,
  mentors: Prisma.sql`role = 'MENTOR'`,
  all: Prisma.sql`true`,
};

const SORT: Record<Sort, Prisma.Sql> = {
  username: Prisma.sql`username`,
  role: Prisma.sql`role::text`,
  email: Prisma.sql`lower(email)`,
};

/** Enrolled first, then mentors, students and everyone else. */
const DEFAULT_ORDER = Prisma.sql`enrolled desc,
  case role when 'MENTOR' then 0 when 'STUDENT' then 1 else 2 end`;

export interface CourseUser {
  id: string;
  username: string;
  name: string;
  email: string | null;
  role: Role;
  image: string | null;
  enrolled: boolean;
  mentorUsername: string | null;
}

/** Everyone the viewer may enrol, with their first enrolment in the course. */
function courseUsers(viewer: SessionUser, courseId: string) {
  const scope = viewer.organizationId
    ? Prisma.sql`u."organizationId" = ${viewer.organizationId}`
    : Prisma.sql`u.id = ${viewer.id}`;
  return Prisma.sql`
    users as (
      select u.id, u.username, u.name, u.email, u.role, u.image,
        e.username is not null as enrolled, e."mentorUsername"
      from "User" u
      left join (
        select distinct on (username) username, "mentorUsername"
        from "EnrolledUsers" where "courseId" = ${courseId}
        order by username, "createdAt", id
      ) e on e.username = u.username
      where ${scope}
    )`;
}

export async function getCourseUsers(
  db: Db,
  viewer: SessionUser,
  {
    courseId,
    tab,
    search,
    sort,
    direction,
    ...page
  }: PaginationInput & {
    courseId: string;
    tab: Tab;
    search?: string;
    sort?: Sort;
    direction: "asc" | "desc";
  },
) {
  const listed = Prisma.sql`
    ${courseUsers(viewer, courseId)},
    listed as (
      select * from users where ${TAB[tab]} and ${
        search
          ? Prisma.sql`(
              strpos(lower(username), lower(${search})) > 0
              or strpos(lower(name), lower(${search})) > 0
              or strpos(lower(coalesce(email, '')), lower(${search})) > 0
            )`
          : Prisma.sql`true`
      }
    )`;
  const order = sort
    ? Prisma.sql`${SORT[sort]} ${direction === "asc" ? Prisma.sql`asc` : Prisma.sql`desc`}`
    : DEFAULT_ORDER;
  const [items, [count]] = await Promise.all([
    db.$queryRaw<Array<CourseUser>>`
      with ${listed}
      select * from listed order by ${order}, username
      limit ${page.limit} offset ${(page.page - 1) * page.limit}`,
    db.$queryRaw<Array<{ total: number }>>`
      with ${listed} select count(*)::int as total from listed`,
  ]);
  return toPage(items, count?.total ?? 0, page);
}

/** Numbers for the tabs, and the mentors a student can be given. */
export async function getCourseUserSummary(
  db: Db,
  viewer: SessionUser,
  courseId: string,
) {
  const [counts, mentors] = await Promise.all([
    db.$queryRaw<Array<{ all: number; enrolled: number; mentors: number }>>`
      with ${courseUsers(viewer, courseId)}
      select count(*)::int as "all",
        (count(*) filter (where enrolled))::int as enrolled,
        (count(*) filter (where role = 'MENTOR'))::int as mentors
      from users`,
    db.$queryRaw<Array<{ username: string }>>`
      with ${courseUsers(viewer, courseId)}
      select username from users where enrolled and role = 'MENTOR'
      order by username`,
  ]);
  const {
    all,
    enrolled,
    mentors: mentorCount,
  } = counts[0] ?? {
    all: 0,
    enrolled: 0,
    mentors: 0,
  };
  return {
    counts: {
      all,
      enrolled,
      mentors: mentorCount,
      "not-enrolled": all - enrolled,
    } satisfies Record<Tab, number>,
    mentors: mentors.map(({ username }) => username),
  };
}
