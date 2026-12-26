import { z } from "zod";

import { readStored } from "../lib/college-notices/notices";
import { readerIds } from "../lib/college-notices/readers";
import { idempotentId } from "../lib/idempotency";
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

const EVENT = "COLLEGE_NOTICE";
const AT_ONCE = 500;

export const noticeMessage = (title: string) =>
  toMessage("College notice", title);

export const notifyCollegeNotice = defineJob({
  name: "college-notice.notify",
  input: z.object({ noticeId: z.string() }),

  async run({ noticeId }, { db }) {
    const notice = await db.message.findUnique({
      where: { id: noticeId, group: { type: "COLLEGE" } },
      select: {
        groupId: true,
        senderId: true,
        metadata: true,
        createdAt: true,
        deletedAt: true,
        group: { select: { organizationId: true } },
      },
    });
    const organizationId = notice?.group.organizationId;
    if (!notice || notice.deletedAt || !organizationId) return;
    const settings = await getSendingSettings(db);
    if (!settings.enabled) return;

    const { title, onPhone, ...readers } = readStored(notice.metadata);
    const mayRing = onPhone && settings.events[EVENT];
    const ids = await readerIds(
      db,
      organizationId,
      notice.senderId,
      readers,
      notice.createdAt,
    );
    const now = new Date();
    for (let start = 0; start < ids.length; start += AT_ONCE) {
      const people = await db.user.findMany({
        where: { id: { in: ids.slice(start, start + AT_ONCE) } },
        select: recipientSelect,
      });
      await db.notification.createMany({
        data: people
          .filter((person) => wantsEvent(person, EVENT))
          .map((person) => ({
            // A second run of this job tells nobody twice.
            id: idempotentId(person.id, EVENT, noticeId),
            message: noticeMessage(title),
            eventType: EVENT,
            causedObjects: { groupId: notice.groupId, messageId: noticeId },
            causedById: notice.senderId,
            intendedForId: person.id,
            mediumSent: "NOTIFICATION",
            customLink: "/community?g=notices",
            pushAfter:
              mayRing && isInAudience(settings.audience, person.id)
                ? pushTimeFor(person, EVENT, now)
                : null,
          })),
        skipDuplicates: true,
      });
    }

    // It may have been deleted in the meantime.
    const current = await db.message.findUnique({
      where: { id: noticeId },
      select: { deletedAt: true },
    });
    if (!current || current.deletedAt) {
      await db.notification.deleteMany({
        where: {
          eventType: EVENT,
          causedObjects: { path: ["messageId"], equals: noticeId },
        },
      });
      return;
    }
    if (mayRing) await enqueueAndForget(sendPushes, {});
  },
});
