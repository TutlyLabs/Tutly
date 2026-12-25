import { TRPCError } from "@trpc/server";

import type { TRPCContext } from "../trpc";
import { requireUserInOrganization } from "./authorization";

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
