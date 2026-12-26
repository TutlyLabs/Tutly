import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import {
  findUsernamesIgnoringCase,
  normalizeUsername,
} from "@tutly/auth/usernames";

import type {
  CheckedList,
  CreatePeople,
  ListedPerson,
} from "../../schemas/people";
import { PERSON } from "../home/own-course";
import { storingIdentity } from "../user-management";
import { checkRows } from "./check-list";

export async function checkList(
  db: Pick<Db, "user">,
  organizationId: string,
  rows: readonly ListedPerson[],
): Promise<CheckedList> {
  const usernames = rows.flatMap(({ username }) => username || []);
  const emails = rows.flatMap(({ email }) => email || []);
  const holders = await findUsernamesIgnoringCase(db, usernames);
  const known = await db.user.findMany({
    where: {
      OR: [
        { id: { in: holders.map(({ id }) => id) } },
        { email: { in: emails, mode: "insensitive" } },
      ],
    },
    select: { ...PERSON, email: true, organizationId: true },
  });
  return checkRows(
    rows,
    known.map(({ organizationId: college, ...person }) => ({
      ...person,
      isHere: college === organizationId,
    })),
  );
}

/** Accounts without a password. All of them, or none. */
export async function createPeople(
  db: Db,
  organizationId: string,
  {
    role,
    rows,
  }: Omit<CreatePeople, "role"> & {
    role: CreatePeople["role"] | "ADMIN";
  },
) {
  const checked = await checkList(db, organizationId, rows);
  const wrong = checked.findIndex(({ kind }) => kind !== "new");
  if (wrong >= 0) {
    const { username, name } = rows[wrong]!;
    throw new TRPCError({
      code: "CONFLICT",
      message: `${name || username} was added in the meantime. Nobody was added, look at the list again.`,
    });
  }
  return storingIdentity(
    db.user.createManyAndReturn({
      data: rows.map(({ username, name, email }) => ({
        name,
        role,
        organizationId,
        username: normalizeUsername(username),
        email: email ? email.toLowerCase() : null,
      })),
      select: PERSON,
    }),
  );
}
