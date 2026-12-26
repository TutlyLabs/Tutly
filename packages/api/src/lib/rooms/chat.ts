import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { RoomMessage } from "../../schemas/room";
import type { Me } from "./member";
import { ROOM_LIMITS } from "../../schemas/room";
import { idempotentId, isUniqueViolation } from "../idempotency";
import { requireChat } from "./member";

const LIKE = "👍";

/** The last ones, oldest first. While the timer runs nobody can read them. */
export async function messagesOf(
  db: Db,
  me: Me,
  roomId: string,
  now = new Date(),
): Promise<RoomMessage[]> {
  await requireChat(db, me, roomId, now);
  const messages = await db.message.findMany({
    where: { groupId: roomId, type: { not: "ACTIVITY" } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: ROOM_LIMITS.messages,
    select: {
      id: true,
      senderId: true,
      content: true,
      createdAt: true,
      deletedAt: true,
      reactions: { where: { emoji: LIKE }, select: { userId: true } },
    },
  });
  return messages.reverse().map((message) => ({
    id: message.id,
    by: message.senderId,
    text: message.deletedAt ? "" : message.content,
    at: message.createdAt,
    isDeleted: message.deletedAt !== null,
    likes: message.reactions.length,
    isLiked: message.reactions.some(({ userId }) => userId === me.id),
  }));
}

export async function say(
  db: Db,
  me: Me,
  { roomId, text, key }: { roomId: string; text: string; key?: string },
  now = new Date(),
): Promise<{ id: string }> {
  await requireChat(db, me, roomId, now);
  const id = key && idempotentId(me.id, `room:${roomId}`, key);
  try {
    return await db.message.create({
      data: { id, groupId: roomId, senderId: me.id, content: text },
      select: { id: true },
    });
  } catch (error) {
    if (!id || !isUniqueViolation(error)) throw error;
    return { id };
  }
}

const messageGone = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Message not found" });

async function requireMessage(db: Db, me: Me, messageId: string, now: Date) {
  const message = await db.message.findUnique({
    where: {
      id: messageId,
      deletedAt: null,
      group: { type: "ROOM", members: { some: { userId: me.id } } },
    },
    select: { groupId: true, senderId: true },
  });
  if (!message) throw messageGone();
  await requireChat(db, me, message.groupId, now);
  return message;
}

export async function like(
  db: Db,
  me: Me,
  messageId: string,
  on: boolean,
  now = new Date(),
): Promise<string> {
  const { groupId } = await requireMessage(db, me, messageId, now);
  const own = { messageId, userId: me.id, emoji: LIKE };
  if (on)
    await db.messageReaction.createMany({ data: [own], skipDuplicates: true });
  else await db.messageReaction.deleteMany({ where: own });
  return groupId;
}

/** Only the own words. */
export async function unsay(
  db: Db,
  me: Me,
  messageId: string,
  now = new Date(),
): Promise<string> {
  const { groupId, senderId } = await requireMessage(db, me, messageId, now);
  if (senderId !== me.id) throw messageGone();
  await db.message.update({
    where: { id: messageId },
    data: { deletedAt: now },
  });
  return groupId;
}
