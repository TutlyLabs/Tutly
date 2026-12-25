import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import {
  findUsernamesIgnoringCase,
  normalizeUsername,
} from "@tutly/auth/usernames";

import type { TRPCContext } from "../trpc";
import { requireUserInOrganization } from "./authorization";
import { counted, refuseWhileAttached } from "./deletions";

const ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN"]);

/** Admin-tier accounts are managed by super admins, or by their own holder. */
export function assertCanManageAccount(
  actor: { id: string; role: string },
  target: { id: string; role: string },
) {
  if (
    ADMIN_ROLES.has(target.role) &&
    actor.role !== "SUPER_ADMIN" &&
    actor.id !== target.id
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You cannot manage this account",
    });
  }
}

export async function requireManageableUser(ctx: TRPCContext, userId: string) {
  const target = await requireUserInOrganization(ctx, userId);
  assertCanManageAccount(ctx.session!.user!, target);
  return target;
}

const errorCode = (error: unknown) => (error as { code?: string }).code;

/** Deletes an account nobody would miss; anything with history is disabled. */
export async function deleteUnusedAccount(db: Db, userId: string) {
  const refuse = (...attached: (string | null)[]) =>
    refuseWhileAttached(
      "This account",
      attached,
      "Disable the account instead: the person can no longer sign in, and their records are kept.",
    );

  const [submissions, { _count: records }] = await Promise.all([
    db.submission.count({ where: { enrolledUser: { user: { id: userId } } } }),
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        _count: {
          select: {
            course: true,
            enrolledUsers: true,
            assignedMentees: true,
            Attendence: true,
            messagesSent: true,
            uploadedFiles: true,
          },
        },
      },
    }),
  ]);
  refuse(
    counted(records.course, "course"),
    counted(records.enrolledUsers, "course enrolment"),
    counted(records.assignedMentees, "assigned student"),
    counted(submissions, "submission"),
    counted(records.Attendence, "attendance record"),
    counted(records.messagesSent, "chat message"),
    counted(records.uploadedFiles, "uploaded file"),
  );

  try {
    await db.user.delete({ where: { id: userId } });
  } catch (error) {
    if (errorCode(error) === "P2003") refuse("other records");
    throw error;
  }
}

interface AccountIdentity {
  /** Set when the account already exists. */
  id?: string;
  username: string;
  email: string;
}

const repeated = (values: string[]) => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
];

function named(label: string, values: string[]) {
  if (values.length === 0) return null;
  const more = values.length > 5 ? ` and ${values.length - 5} more` : "";
  return `${label}: ${values.slice(0, 5).join(", ")}${more}.`;
}

/**
 * Refuses usernames and email addresses held by someone else, in any
 * organisation, and returns the username to store for each row. Usernames that
 * differ only by case count as the same, and an account keeps its own spelling.
 */
export async function claimIdentities(db: Db, rows: AccountIdentity[]) {
  const usernames = rows.map((row) => normalizeUsername(row.username));
  const emails = rows.map((row) => row.email);
  const [usernameHolders, emailHolders] = await Promise.all([
    findUsernamesIgnoringCase(db, usernames),
    db.user.findMany({
      where: { email: { in: emails } },
      select: { id: true, email: true },
    }),
  ]);

  const takenUsernames = usernames.filter((username, index) =>
    usernameHolders.some(
      (holder) =>
        normalizeUsername(holder.username) === username &&
        holder.id !== rows[index]?.id,
    ),
  );
  const takenEmails = rows
    .filter((row) =>
      emailHolders.some(
        (holder) => holder.email === row.email && holder.id !== row.id,
      ),
    )
    .map((row) => row.email);

  const problems = [
    named("Listed more than once", [
      ...repeated(usernames),
      ...repeated(emails),
    ]),
    named("Username already taken", takenUsernames),
    named("Email address already in use", takenEmails),
  ].filter((problem) => problem !== null);
  if (problems.length > 0) {
    throw new TRPCError({ code: "CONFLICT", message: problems.join(" ") });
  }

  return rows.map((row, index) => {
    const username = usernames[index]!;
    const own = usernameHolders.find((holder) => holder.id === row.id);
    return own && normalizeUsername(own.username) === username
      ? own.username
      : username;
  });
}

/** Covers the moment between checking an identity and storing it. */
export async function storingIdentity<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    if (errorCode(error) !== "P2002") throw error;
    throw new TRPCError({
      code: "CONFLICT",
      message: "That username or email address was just taken. Try again.",
    });
  }
}

/** Sets the password, whether or not the person has one yet. */
export async function saveCredentialPassword(
  db: Pick<Db, "account">,
  userId: string,
  password: string,
) {
  const { count } = await db.account.updateMany({
    where: { userId, providerId: "credential" },
    data: { password },
  });
  if (count > 0) return;
  await db.account.create({
    data: { accountId: userId, userId, providerId: "credential", password },
  });
}

const TEXT_COLUMNS = new Set(["name", "username", "email"]);
const SORT_COLUMNS = new Set([
  "name",
  "username",
  "email",
  "role",
  "disabledAt",
  "lastSeen",
  "createdAt",
]);
const LISTED_ROLES = ["STUDENT", "MENTOR"] as const;

function textCondition(operator: string, value: string) {
  switch (operator) {
    case "equals":
      return value;
    case "contains":
    case "startsWith":
    case "endsWith":
      return { [operator]: value, mode: "insensitive" };
    default:
      return null;
  }
}

/** Turns `column:operator:value` table filters into `where` parts for User. */
export function userTableFilters(filters: string[] = []) {
  const parts: Record<string, unknown>[] = [];
  for (const filter of filters) {
    const [column, operator, value] = filter.split(":");
    if (!column || !operator || !value) continue;

    if (column === "role") {
      const wanted = value.toUpperCase();
      parts.push({
        role: {
          in: LISTED_ROLES.filter((role) =>
            operator === "equals" ? role === wanted : role.includes(wanted),
          ),
        },
      });
    } else if (TEXT_COLUMNS.has(column)) {
      const condition = textCondition(operator, value);
      if (condition) parts.push({ [column]: condition });
    }
  }
  return parts;
}

export function userTableSort(column: string, direction: string) {
  return {
    [SORT_COLUMNS.has(column) ? column : "name"]:
      direction === "desc" ? ("desc" as const) : ("asc" as const),
  };
}

type JsonObject = Record<string, unknown>;

function pick(value: unknown, keys: string[]) {
  const source = (value ?? {}) as JsonObject;
  return Object.fromEntries(
    keys.filter((key) => source[key] != null).map((key) => [key, source[key]]),
  );
}

interface ProfileDetails {
  academicDetails: unknown;
  address: unknown;
  metadata: unknown;
  dateOfBirth: Date | null;
  gender: string | null;
}

/** What a profile page shows to everyone except the person it describes. */
export function publicProfileDetails<T extends ProfileDetails>(
  profile: T,
  { includeAcademics }: { includeAcademics: boolean },
) {
  return {
    ...profile,
    academicDetails: includeAcademics
      ? profile.academicDetails
      : pick(profile.academicDetails, ["college", "branch", "academicYear"]),
    address: pick(profile.address, ["city", "state"]),
    metadata: pick(profile.metadata, ["projects"]),
    dateOfBirth: null,
    gender: null,
  };
}
