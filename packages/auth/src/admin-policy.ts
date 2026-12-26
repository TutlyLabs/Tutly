import { APIError } from "better-auth/api";

import type { Db } from "@tutly/db";

import type { RoleName } from "./permissions";
import { ac } from "./permissions";

const impersonator = ac.newRole({ user: ["impersonate"] });
const none = ac.newRole({});

/** Grants for better-auth's own `/admin/*` routes. */
export const ADMIN_PLUGIN_ROLES = {
  STUDENT: none,
  MENTOR: none,
  INSTRUCTOR: impersonator,
  ADMIN: impersonator,
  SUPER_ADMIN: impersonator,
} satisfies Record<RoleName, unknown>;

export const DISABLED_ADMIN_PATHS = [
  "/admin/set-role",
  "/admin/get-user",
  "/admin/create-user",
  "/admin/update-user",
  "/admin/list-users",
  "/admin/list-user-sessions",
  "/admin/ban-user",
  "/admin/unban-user",
  "/admin/revoke-user-session",
  "/admin/revoke-user-sessions",
  "/admin/remove-user",
  "/admin/set-user-password",
  "/admin/has-permission",
  // Not of the plugin, but it answers with what signs a device in.
  "/list-sessions",
];

export async function assertCanImpersonate(
  db: Db,
  actorId: string,
  targetId: string,
) {
  const select = { role: true, organizationId: true, disabledAt: true };
  const [actor, target] = await Promise.all([
    db.user.findUnique({ where: { id: actorId }, select }),
    db.user.findUnique({ where: { id: targetId }, select }),
  ]);

  const sameOrganization =
    Boolean(actor?.organizationId) &&
    actor?.organizationId === target?.organizationId;

  if (
    !actor ||
    !target ||
    actor.disabledAt ||
    (actor.role !== "SUPER_ADMIN" && !sameOrganization)
  ) {
    throw new APIError("NOT_FOUND", { message: "User not found" });
  }
}
