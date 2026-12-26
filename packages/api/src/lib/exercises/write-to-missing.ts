import type { Db } from "@tutly/db";

import type { ReportScope } from "../reports/people";
import { enqueueAndForget } from "../../jobs/enqueue";
import { notifyChatMessage } from "../../jobs/notify-chat-message";
import { idempotentId } from "../idempotency";
import { readStudents } from "./how-it-went";

const AT_ONCE = 20;

async function chatWith(
  db: Db,
  sender: { id: string; organizationId: string | null },
  userId: string,
) {
  const both = [sender.id, userId];
  const existing = await db.chatGroup.findFirst({
    where: {
      type: "DIRECT",
      AND: [
        ...both.map((id) => ({ members: { some: { userId: id } } })),
        { members: { every: { userId: { in: both } } } },
      ],
    },
    select: { id: true },
  });
  if (existing) return existing.id;
  const id = idempotentId(sender.id, "direct-chat", userId);
  await db.chatGroup.upsert({
    where: { id },
    update: {},
    create: {
      id,
      name: "DM",
      type: "DIRECT",
      createdById: sender.id,
      organizationId: sender.organizationId,
      members: { create: both.map((userId) => ({ userId })) },
    },
  });
  return id;
}

/**
 * One message each, in the chat with the teacher, so everybody can answer.
 * Whoever has handed in by now gets none.
 */
export async function writeToMissing(
  db: Db,
  {
    exerciseId,
    senderId,
    text,
    key,
    ...scope
  }: ReportScope & {
    exerciseId: string;
    senderId: string;
    text: string;
    key: string;
  },
): Promise<{ written: number }> {
  const [sender, students] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: senderId },
      select: { id: true, organizationId: true },
    }),
    readStudents(db, exerciseId, scope),
  ]);
  const missing = students.filter(
    ({ id, handIns }) => handIns === 0 && id !== senderId,
  );
  for (let start = 0; start < missing.length; start += AT_ONCE) {
    await Promise.all(
      missing.slice(start, start + AT_ONCE).map(async (student) => {
        const groupId = await chatWith(db, sender, student.id);
        const id = idempotentId(senderId, `message:${groupId}`, key);
        const { count } = await db.message.createMany({
          data: [{ id, groupId, senderId, content: text }],
          skipDuplicates: true,
        });
        if (count === 0) return;
        await db.chatGroup.update({
          where: { id: groupId },
          data: { updatedAt: new Date() },
          select: { id: true },
        });
        await enqueueAndForget(
          notifyChatMessage,
          { messageId: id },
          { key: id },
        );
      }),
    );
  }
  return { written: missing.length };
}
