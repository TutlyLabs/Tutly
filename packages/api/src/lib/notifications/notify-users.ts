import type { Db } from "@tutly/db";

import type { Announcement } from "./events";
import type { SendableEvent } from "./settings";
import { enqueueAndForget } from "../../jobs/enqueue";
import { sendPushes } from "../../jobs/send-pushes";
import { idempotentId } from "../idempotency";
import { toMessage } from "./message";
import {
  isActive,
  pushTimeFor,
  recipientSelect,
  wantsEvent,
} from "./recipients";
import { getAudience, isInAudience } from "./settings";

const CHUNK = 1_000;

export interface UserMessage extends Announcement {
  userId: string;
}

/**
 * Tells a list of people, each with their own text. Call it from a job. The
 * same event and key reach a person once, however often this runs. The owner's
 * switches, personal switches and the silent night all apply.
 */
export async function notifyUsers(
  db: Db,
  event: SendableEvent,
  key: string,
  messages: readonly UserMessage[],
  now = new Date(),
): Promise<void> {
  const audience = await getAudience(db, event);
  if (!audience) return;
  const allowed = messages.filter(({ userId }) =>
    isInAudience(audience, userId),
  );

  for (let start = 0; start < allowed.length; start += CHUNK) {
    const chunk = allowed.slice(start, start + CHUNK);
    const users = await db.user.findMany({
      where: { id: { in: chunk.map((message) => message.userId) } },
      select: recipientSelect,
    });
    const byId = new Map(users.map((user) => [user.id, user]));
    await db.notification.createMany({
      data: chunk.flatMap(({ userId, title, body, url }) => {
        const user = byId.get(userId);
        if (!user || !isActive(user, now) || !wantsEvent(user, event)) {
          return [];
        }
        return {
          id: idempotentId(userId, `notify:${event}`, key),
          intendedForId: userId,
          eventType: event,
          mediumSent: "NOTIFICATION" as const,
          message: toMessage(title, body),
          customLink: url,
          pushAfter: pushTimeFor(user, event, now),
          createdAt: now,
        };
      }),
      skipDuplicates: true,
    });
  }
  await enqueueAndForget(sendPushes, {});
}
