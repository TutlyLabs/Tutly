import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { Role } from "@tutly/db/client";

import type { ListedPerson } from "../schemas/people";
import { PERSON } from "./home/own-course";
import { checkList, createPeople } from "./people/add";
import { newFirstPassword } from "./people/one";

/** Who already works at the college. A student never runs it. */
const CAN_BECOME_ADMIN: Role[] = ["INSTRUCTOR", "MENTOR"];

export async function staffOf(
  db: Db,
  organizationId: string,
  { search, limit }: { search?: string; limit: number },
) {
  const text = { contains: search, mode: "insensitive" } as const;
  const staff = await db.user.findMany({
    where: {
      organizationId,
      role: { in: CAN_BECOME_ADMIN },
      disabledAt: null,
      ...(search && { OR: [{ name: text }, { username: text }] }),
    },
    select: { ...PERSON, role: true },
    // Instructors stand before mentors in the list of roles.
    orderBy: [{ role: "asc" }, { name: "asc" }, { id: "asc" }],
    take: limit,
  });
  return staff.map(({ role, ...person }) => ({ person, role }));
}

export async function adminsOf(db: Db, organizationId: string) {
  const admins = await db.user.findMany({
    where: { organizationId, role: "ADMIN" },
    select: {
      ...PERSON,
      email: true,
      lastSeen: true,
      disabledAt: true,
      oneTimePasswordUntil: true,
      _count: { select: { accounts: true } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return admins.map(
    ({
      email,
      lastSeen,
      disabledAt,
      oneTimePasswordUntil,
      _count,
      ...person
    }) => ({
      person,
      email,
      lastHere: lastSeen,
      isDisabled: disabledAt !== null,
      hasOwnPassword: _count.accounts > 0 && oneTimePasswordUntil === null,
    }),
  );
}

/** How many admins each of these colleges has. */
export async function adminCounts(db: Db, organizationIds: string[]) {
  const counts = await db.user.groupBy({
    by: ["organizationId"],
    where: {
      organizationId: { in: organizationIds },
      role: "ADMIN",
      disabledAt: null,
    },
    _count: true,
  });
  return new Map(counts.map((row) => [row.organizationId, row._count]));
}

const notFound = (what: string) =>
  new TRPCError({ code: "NOT_FOUND", message: `${what} not found` });

/** Whoever stops being an admin is an instructor again. */
export async function setCollegeAdmin(
  db: Db,
  { userId, isAdmin }: { userId: string; isAdmin: boolean },
) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { role: true, organizationId: true, disabledAt: true },
  });
  if (!user?.organizationId) throw notFound("Person");
  if ((user.role === "ADMIN") === isAdmin) return;
  if (isAdmin && (user.disabledAt || !CAN_BECOME_ADMIN.includes(user.role)))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Choose an instructor or a mentor who can sign in",
    });
  if (!isAdmin && user.role !== "ADMIN") throw notFound("Admin");
  // Only from the role that was looked at.
  const { count } = await db.user.updateMany({
    where: { id: userId, role: user.role },
    data: { role: isAdmin ? "ADMIN" : "INSTRUCTOR" },
  });
  if (count === 0) throw notFound("Person");
}

/** For a college where nobody is yet. The password is shown once. */
export async function addCollegeAdmin(
  db: Db,
  organizationId: string,
  person: Omit<ListedPerson, "row">,
) {
  const college = await db.organization.findUnique({
    where: { id: organizationId },
    select: { id: true },
  });
  if (!college) throw notFound("College");
  const rows = [{ ...person, row: 1 }];
  const [checked] = await checkList(db, organizationId, rows);
  if (checked?.kind !== "new")
    throw new TRPCError({
      code: "CONFLICT",
      message:
        checked?.kind === "problem"
          ? checked.text
          : "This person is on Tutly already",
    });
  const [created] = await createPeople(db, organizationId, {
    role: "ADMIN",
    rows,
  });
  return { oneTimePassword: await newFirstPassword(db, created!.id) };
}

export async function newAdminPassword(db: Db, userId: string) {
  const admin = await db.user.findFirst({
    where: { id: userId, role: "ADMIN", organizationId: { not: null } },
    select: { id: true },
  });
  if (!admin) throw notFound("Admin");
  return { oneTimePassword: await newFirstPassword(db, admin.id) };
}
