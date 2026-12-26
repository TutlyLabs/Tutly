import { z } from "zod";

import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { Transaction } from "../idempotency";
import { idSchema } from "../../schemas/common";
import { idempotentId } from "../idempotency";

export const READER_ROLES = [
  "STUDENT",
  "MENTOR",
  "INSTRUCTOR",
  "ADMIN",
] as const;
export type ReaderRole = (typeof READER_ROLES)[number];

/** Everybody in one of the courses, and everybody with one of the roles. */
export const readersSchema = z.object({
  courseIds: z.array(idSchema).max(50).default([]),
  roles: z.array(z.enum(READER_ROLES)).default([]),
});
export type Readers = z.infer<typeof readersSchema>;

/** One chat for each college, so its id can be known before it is there. */
export const noticesGroupId = (organizationId: string) =>
  idempotentId(organizationId, "college", "notices");

/** The account of `u` is in use. */
export const isInUse = Prisma.sql`(
  u."disabledAt" is null
  and (u.banned is not true or u."banExpires" <= now())
)`;

/** Whether `u` is somebody a notice is for: at the time it was sent. */
const isReader = (roles: Prisma.Sql, courseIds: Prisma.Sql, at: Prisma.Sql) => {
  const inCourse = (person: Prisma.Sql) => Prisma.sql`exists (
    select 1 from "EnrolledUsers" e
    where ${person} = u.username
      and jsonb_exists(${courseIds}, e."courseId")
      and (e."endDate" is null or e."endDate" > ${at})
  )`;
  return Prisma.sql`(
    jsonb_exists(${roles}, u.role::text)
    or ${inCourse(Prisma.sql`e.username`)}
    or u.role = 'MENTOR' and ${inCourse(Prisma.sql`e."mentorUsername"`)}
  )`;
};

/** Whether the notice `m` is for `u`. */
export const isForReader = isReader(
  Prisma.sql`m.metadata->'roles'`,
  Prisma.sql`m.metadata->'courseIds'`,
  Prisma.sql`m."createdAt"`,
);

/** `u` opened the notices after `m` was sent. */
export const hasRead = Prisma.sql`exists (
  select 1 from "GroupMember" g
  where g."groupId" = m."groupId" and g."userId" = u.id
    and g."lastReadAt" >= m."createdAt"
)`;

/** The people `u` a notice of the college is for. Who writes it is not one. */
const chosen = (
  organizationId: string,
  writerId: string,
  { roles, courseIds }: Readers,
  at: Date,
) => Prisma.sql`
  u."organizationId" = ${organizationId} and u.id <> ${writerId}
    and ${isInUse}
    and ${isReader(
      Prisma.sql`${JSON.stringify(roles)}::jsonb`,
      Prisma.sql`${JSON.stringify(courseIds)}::jsonb`,
      Prisma.sql`${at}`,
    )}`;

export const countReaders = (
  db: Db,
  organizationId: string,
  writerId: string,
  readers: Readers,
) =>
  db.$queryRaw<{ role: ReaderRole; count: number }[]>`
    select u.role::text as role, count(*)::int as count from "User" u
    where ${chosen(organizationId, writerId, readers, new Date())}
    group by u.role order by count desc, u.role`;

export async function readerIds(
  db: Db | Transaction,
  organizationId: string,
  writerId: string,
  readers: Readers,
  at: Date,
) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    select u.id from "User" u
    where ${chosen(organizationId, writerId, readers, at)} order by u.id`;
  return rows.map(({ id }) => id);
}
