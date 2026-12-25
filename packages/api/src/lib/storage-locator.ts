import type { Db } from "@tutly/db";
import type { Locator } from "@tutly/storage";
import { readSandpackTemplate } from "@tutly/storage";

import type { SandpackTemplate } from "./template-policy";

// Prisma `select` fragment for building a Locator from an attachment row.
export const locatorSelect = {
  id: true,
  courseId: true,
  course: {
    select: {
      id: true,
      createdBy: { select: { organizationId: true } },
    },
  },
} as const;

export type LocatorRow = {
  id: string;
  courseId: string | null;
  course: { createdBy: { organizationId: string | null } } | null;
};

export function locatorFrom(row: LocatorRow): Locator {
  return {
    orgId: row.course?.createdBy?.organizationId ?? null,
    courseId: row.courseId,
    assignmentId: row.id,
  };
}

export async function readTemplateOf(
  db: Pick<Db, "attachment">,
  assignmentId: string,
): Promise<SandpackTemplate | null> {
  const row = await db.attachment.findUnique({
    where: { id: assignmentId },
    select: locatorSelect,
  });
  return row
    ? ((await readSandpackTemplate(
        locatorFrom(row),
      )) as SandpackTemplate | null)
    : null;
}
