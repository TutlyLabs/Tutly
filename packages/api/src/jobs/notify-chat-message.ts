import { z } from "zod";

import type { Db } from "@tutly/db";

import { notificationPreview } from "../lib/chat-notifications";
import { toMessage } from "../lib/notifications/message";
import {
  pushTimeFor,
  recipientSelect,
  wantsEvent,
} from "../lib/notifications/recipients";
import {
  getSendingSettings,
  isInAudience,
} from "../lib/notifications/settings";
import { defineJob } from "./define";
import { enqueueAndForget } from "./enqueue";
import { sendPushes } from "./send-pushes";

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
    const isDirect = message.group.type === "DIRECT";
    const eventType = isDirect ? "DIRECT_MESSAGE" : "CHAT_MENTION";
    const [found, settings] = await Promise.all([
      findRecipients(db, message),
      getSendingSettings(db),
    ]);
    if (found.length === 0 || !settings.enabled) return;
    const notified = await db.notification.findMany({
      where: { intendedForId: { in: found }, ...aboutThisMessage },
      select: { intendedForId: true },
    });
    const done = new Set(notified.map((n) => n.intendedForId));

    const users = await db.user.findMany({
      where: { id: { in: found.filter((userId) => !done.has(userId)) } },
      select: recipientSelect,
    });
    const recipients = users.filter((user) => wantsEvent(user, eventType));

    const now = new Date();
    const preview = notificationPreview(message.type, message.content);
    const text = toMessage(
      isDirect ? message.sender.name : `${message.sender.name} mentioned you`,
      preview,
    );
    const pushTime = (user: (typeof recipients)[number]) =>
      settings.events[eventType] && isInAudience(settings.audience, user.id)
        ? pushTimeFor(user, eventType, now)
        : null;
    await db.notification.createMany({
      data: recipients.map((user) => ({
        message: text,
        eventType,
        causedObjects: { groupId: message.groupId, messageId },
        causedById: message.senderId,
        intendedForId: user.id,
        mediumSent: "NOTIFICATION",
        customLink: `/community?g=${message.groupId}`,
        pushAfter: pushTime(user),
      })),
    });

    // It may have been deleted in the meantime.
    const current = await db.message.findUnique({
      where: { id: messageId },
      select: { deletedAt: true },
    });
    if (!current || current.deletedAt) {
      await db.notification.deleteMany({ where: aboutThisMessage });
      return;
    }
    if (settings.events[eventType]) await enqueueAndForget(sendPushes, {});
  },
});
