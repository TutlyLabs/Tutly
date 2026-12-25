import { z } from "zod";

import type { Db } from "@tutly/db";

import { notificationPreview } from "../lib/chat-notifications";
import { defineJob } from "./define";

async function findRecipients(
  db: Db,
  message: {
    groupId: string;
    senderId: string;
    type: string;
    content: string;
    group: { type: string };
  },
): Promise<string[]> {
  const others = {
    groupId: message.groupId,
    userId: { not: message.senderId },
  };
  if (message.group.type === "DIRECT") {
    const members = await db.groupMember.findMany({
      where: others,
      select: { userId: true },
    });
    return members.map((member) => member.userId);
  }
  if (message.type !== "TEXT") return [];

  const names = [...message.content.matchAll(/@(\w+)/g)].map((m) => m[1]!);
  if (names.length === 0) return [];
  const mentioned = await db.groupMember.findMany({
    where: { ...others, user: { username: { in: names } } },
    select: { userId: true },
  });
  return mentioned.map((member) => member.userId);
}

export const notifyChatMessage = defineJob({
  name: "chat.notify",
  input: z.object({ messageId: z.string() }),

  async run({ messageId }, { db }) {
    const message = await db.message.findUnique({
      where: { id: messageId },
      select: {
        groupId: true,
        senderId: true,
        content: true,
        type: true,
        deletedAt: true,
        group: { select: { type: true } },
        sender: { select: { name: true } },
      },
    });
    if (!message || message.deletedAt) return;

    const aboutThisMessage = {
      causedObjects: { path: ["messageId"], equals: messageId },
    };
    const recipients = await findRecipients(db, message);
    if (recipients.length === 0) return;
    const notified = await db.notification.findMany({
      where: { intendedForId: { in: recipients }, ...aboutThisMessage },
      select: { intendedForId: true },
    });
    const done = new Set(notified.map((n) => n.intendedForId));

    const isDirect = message.group.type === "DIRECT";
    const preview = notificationPreview(message.type, message.content);
    await db.notification.createMany({
      data: recipients
        .filter((userId) => !done.has(userId))
        .map((userId) => ({
          message: isDirect
            ? `${message.sender.name}: ${preview}`
            : `${message.sender.name} mentioned you: ${preview}`,
          eventType: isDirect ? "DIRECT_MESSAGE" : "CHAT_MENTION",
          causedObjects: { groupId: message.groupId, messageId },
          causedById: message.senderId,
          intendedForId: userId,
          mediumSent: "NOTIFICATION",
          customLink: `/community?g=${message.groupId}`,
        })),
    });

    // It may have been deleted in the meantime.
    const current = await db.message.findUnique({
      where: { id: messageId },
      select: { deletedAt: true },
    });
    if (!current || current.deletedAt) {
      await db.notification.deleteMany({ where: aboutThisMessage });
    }
  },
});
