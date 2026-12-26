import type { RouterInputs, RouterOutputs } from "@/trpc/react";

export type College =
  RouterOutputs["superAdmin"]["listOrganizations"]["organizations"][number];
export type OneCollege = RouterOutputs["superAdmin"]["getOrganization"];
export type Status = College["status"];
export type Address = OneCollege["domains"][number];
export type AddressStatus = Address["status"];
export type Role = NonNullable<RouterInputs["superAdmin"]["listUsers"]["role"]>;

export const COLLEGES = "/super-admin/organizations";
export const collegeHref = (id: string) => `${COLLEGES}/detail?id=${id}`;
export const peopleHref = (collegeId: string) =>
  `/super-admin/users?orgId=${collegeId}`;

export const STATUS: Record<Status, string> = {
  PENDING: "New",
  ACTIVE: "In use",
  SUSPENDED: "Paused",
  ARCHIVED: "Closed",
};
export const STATUSES = Object.keys(STATUS) as Status[];

export const ADDRESS_STATUS: Record<AddressStatus, string> = {
  ACTIVE: "Works",
  PENDING_VERIFICATION: "Waits for the record",
  FAILED: "Does not work",
  REMOVED: "Removed",
};

export const ROLE: Record<Role, string> = {
  STUDENT: "Student",
  MENTOR: "Mentor",
  INSTRUCTOR: "Instructor",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super admin",
};
