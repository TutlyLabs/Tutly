import { z } from "zod";

import { notifyUsers } from "../lib/notifications/notify-users";
import { defineJob } from "./define";

/** Tells everybody who wrote a test, once, however often marks are released. */
export const tellMarks = defineJob({
  name: "papers.tell-marks",
  input: z.object({ testId: z.string() }),

  async run({ testId }, { db }) {
    const test = await db.attachment.findUnique({
      where: { id: testId, attachmentType: "TEST" },
      select: {
        title: true,
        submissions: {
          where: { points: { some: {} } },
          select: {
            enrolledUser: { select: { user: { select: { id: true } } } },
          },
        },
      },
    });
    if (!test) return;
    await notifyUsers(
      db,
      "ASSIGNMENT_REVIEWED",
      `test:${testId}`,
      test.submissions.map(({ enrolledUser }) => ({
        userId: enrolledUser.user.id,
        title: "Your marks are out",
        body: test.title,
        url: `/tests/detail?id=${testId}`,
      })),
    );
  },
});
