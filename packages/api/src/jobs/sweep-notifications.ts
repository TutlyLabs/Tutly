import { z } from "zod";

import type { GroupedEvent } from "../lib/notifications/settings";
import { sendDuePushes } from "../lib/notifications/deliver";
import { CATEGORY_OF } from "../lib/notifications/settings";
import { announceGroup } from "./announce-group";
import { defineJob } from "./define";
import { enqueueAndForget } from "./enqueue";

/**
 * The database decides what has to be sent, so nothing is lost when a queued
 * job is. This also sends the pushes that were held overnight.
 */
export const sweepNotifications = defineJob({
  name: "notifications.sweep",
  input: z.object({}),
  attempts: 1,
  repeat: { pattern: "*/5 * * * *", timezone: "Asia/Kolkata" },

  async run(_input, { db }) {
    const groups = await db.events.findMany({
      where: { announceToCourseId: { not: null } },
      select: { eventCategory: true, announceToCourseId: true },
      distinct: ["eventCategory", "announceToCourseId"],
    });
    for (const { eventCategory, announceToCourseId: courseId } of groups) {
      const eventType = (Object.keys(CATEGORY_OF) as GroupedEvent[]).find(
        (event) => CATEGORY_OF[event] === eventCategory,
      );
      if (!eventType || !courseId) continue;
      await enqueueAndForget(announceGroup, { eventType, courseId });
    }
    await sendDuePushes(db);
  },
});
