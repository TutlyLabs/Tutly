import { z } from "zod";

import { notifyUsers } from "../lib/notifications/notify-users";
import { defineJob } from "./define";

/** Tells a student what was decided about answers that came after the end. */
export const tellLate = defineJob({
  name: "papers.tell-late",
  input: z.object({
    testId: z.string(),
    userId: z.string(),
    isCounted: z.boolean(),
  }),

  async run({ testId, userId, isCounted }, { db }) {
    const test = await db.attachment.findUnique({
      where: { id: testId, attachmentType: "TEST" },
      select: { title: true },
    });
    if (!test) return;
    await notifyUsers(
      db,
      "ASSIGNMENT_REVIEWED",
      `late:${testId}:${isCounted}`,
      [
        {
          userId,
          title: isCounted
            ? "Your late answers count"
            : "Your late answers were left out",
          body: test.title,
          url: `/tests/detail?id=${testId}`,
        },
      ],
    );
  },
});
