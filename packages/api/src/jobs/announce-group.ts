import { z } from "zod";

import type { GroupedEvent } from "../lib/notifications/settings";
import { EVENTS } from "../lib/notifications/events";
import { sendGroup } from "../lib/notifications/group";
import { defineJob } from "./define";
import { enqueueAndForget } from "./enqueue";
import { sendPushes } from "./send-pushes";

const eventNames = Object.keys(EVENTS) as [GroupedEvent, ...GroupedEvent[]];

export const announceGroup = defineJob({
  name: "notifications.announce",
  input: z.object({ eventType: z.enum(eventNames), courseId: z.string() }),

  async run({ eventType, courseId }, { db }): Promise<{ notified: number }> {
    const { checkAgainInMs, notified, pushFrom } = await sendGroup(
      db,
      eventType,
      courseId,
    );
    if (checkAgainInMs) {
      await enqueueAndForget(
        announceGroup,
        { eventType, courseId },
        { delayMs: checkAgainInMs },
      );
    }
    if (pushFrom && pushFrom.getTime() <= Date.now()) {
      await enqueueAndForget(sendPushes, {});
    }
    return { notified };
  },
});
