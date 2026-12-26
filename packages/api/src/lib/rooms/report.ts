import type { Db } from "@tutly/db";

import type { Me } from "./member";
import { idempotentId } from "../idempotency";
import { fileReport } from "../message-reports";
import { notFound, requireMember } from "./member";

const KEPT = 10;

/**
 * About a person, also when they wrote nothing. It keeps what was said last, so
 * the college can read it even when the messages or the room are gone.
 */
export async function reportPerson(
  db: Db,
  me: Me,
  {
    roomId,
    userId,
    reason,
  }: { roomId: string; userId: string; reason: string },
  now = new Date(),
): Promise<{ isNew: boolean }> {
  await requireMember(db, me.id, roomId);
  const person = await db.groupMember.findUnique({
    where: { groupId_userId: { groupId: roomId, userId } },
    select: { userId: true },
  });
  if (!person || userId === me.id) throw notFound();
  const last = await db.message.findMany({
    where: { groupId: roomId, type: { not: "ACTIVITY" } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: KEPT,
    select: {
      content: true,
      createdAt: true,
      sender: { select: { id: true, name: true } },
    },
  });
  // One a day of each reporter about each person.
  const day = now.toISOString().slice(0, 10);
  const id = idempotentId(me.id, `room-report:${roomId}:${userId}`, day);
  await db.message.createMany({
    data: [
      {
        id,
        groupId: roomId,
        senderId: userId,
        type: "ACTIVITY",
        content: "Reported in a room",
        metadata: {
          reportedPerson: true,
          last: last.reverse().map(({ content, createdAt, sender }) => ({
            by: sender.name,
            byId: sender.id,
            text: content,
            at: createdAt.toISOString(),
          })),
        },
      },
    ],
    skipDuplicates: true,
  });
  return fileReport(db, me, { id, senderId: userId }, reason);
}
