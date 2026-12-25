import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import { dayKeyOf, weekKeyOf } from "@tutly/utils/engagement";

import { pointsOf, withStudents } from "./ledger";

/** A second click on the same button is not a second decision. */
const REPEAT_MS = 60_000;

/** Takes points away for a reason the student can read, down to zero. */
export async function adjustPoints(
  db: Db,
  {
    actorId,
    courseId,
    username,
    points,
    reason,
  }: {
    actorId: string;
    courseId: string;
    username: string;
    points: number;
    reason: string;
  },
  now = new Date(),
): Promise<void> {
  const student = await db.user.findFirst({
    where: {
      username,
      role: "STUDENT",
      enrolledUsers: { some: { courseId } },
    },
    select: { id: true },
  });
  if (!student) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This student is not in the course",
    });
  }
  const userId = student.id;

  await withStudents(db, [userId], async (tx) => {
    const repeated = await tx.pointEvent.count({
      where: {
        userId,
        kind: "STAFF_ADJUSTMENT",
        actorId,
        courseId,
        reason,
        createdAt: { gte: new Date(now.getTime() - REPEAT_MS) },
      },
    });
    if (repeated > 0) return;
    const { lifetime } = await pointsOf(tx, userId, weekKeyOf(now));
    const removed = Math.min(-points, lifetime);
    if (removed === 0) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "This student has no points to remove",
      });
    }
    await tx.pointEvent.create({
      data: {
        userId,
        courseId,
        kind: "STAFF_ADJUSTMENT",
        refId: randomUUID(),
        points: -removed,
        day: dayKeyOf(now),
        reason,
        actorId,
      },
    });
  });
}
