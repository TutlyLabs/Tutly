import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

export function counted(
  count: number,
  singular: string,
  plural = `${singular}s`,
) {
  return count > 0 ? `${count} ${count === 1 ? singular : plural}` : null;
}

function sentence(parts: string[]) {
  const last = parts[parts.length - 1] ?? "";
  if (parts.length < 2) return last;
  return `${parts.slice(0, -1).join(", ")} and ${last}`;
}

/** Refuses a deletion, naming what is attached and what to do instead. */
export function refuseWhileAttached(
  subject: string,
  attached: (string | null)[],
  instead: string,
) {
  const present = attached.filter((part) => part !== null);
  if (present.length === 0) return;
  throw new TRPCError({
    code: "CONFLICT",
    message: `${subject} has ${sentence(present)}, so it cannot be deleted. ${instead}`,
  });
}

/** Student work is never deleted along with its assignment. */
export async function requireDeletableAssignment(db: Db, assignmentId: string) {
  const [submitted, inProgress] = await Promise.all([
    db.submission.count({
      where: { attachmentId: assignmentId, status: "SUBMITTED" },
    }),
    db.submission.count({
      where: { attachmentId: assignmentId, status: "IN_PROGRESS" },
    }),
  ]);
  refuseWhileAttached(
    "This assignment",
    [counted(submitted, "submission"), counted(inProgress, "unfinished draft")],
    "Edit the assignment instead, or delete its submissions first if they are no longer needed.",
  );
}

/** Attendance belongs to its class; assignments stay in the course. */
export async function deleteClassWithAttendance(db: Db, classId: string) {
  const [, deleted] = await db.$transaction([
    db.attendance.deleteMany({ where: { classId } }),
    db.class.delete({ where: { id: classId } }),
  ]);
  return deleted;
}
