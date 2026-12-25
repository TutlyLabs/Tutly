import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/browser";

import { isUniqueViolation } from "./idempotency";

/**
 * Inserts a class's attendance. The unique (username, classId) constraint
 * decides; sending the same sheet again reports the rows that are already
 * there, and a different one is refused instead of being dropped silently.
 */
export async function createAttendanceOnce(
  db: Db,
  classId: string,
  rows: Prisma.AttendanceCreateManyInput[],
): Promise<{ count: number }> {
  if (new Set(rows.map((row) => row.username)).size !== rows.length) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The sheet lists the same student more than once",
    });
  }

  try {
    return await db.attendance.createMany({ data: rows });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }

  const existing = await db.attendance.findMany({
    where: { classId, username: { in: rows.map((row) => row.username) } },
    select: { username: true, attended: true, attendedDuration: true },
  });
  const byUsername = new Map(existing.map((row) => [row.username, row]));
  const isRepeat = rows.every((row) => {
    const stored = byUsername.get(row.username);
    return (
      stored?.attended === (row.attended ?? false) &&
      stored.attendedDuration === (row.attendedDuration ?? null)
    );
  });
  if (isRepeat) return { count: rows.length };

  throw new TRPCError({
    code: "CONFLICT",
    message: `Attendance is already uploaded for ${existing.length} of these students. Clear it before uploading a different sheet.`,
  });
}
