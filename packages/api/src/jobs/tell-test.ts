import { z } from "zod";

import { notifyUsers } from "../lib/notifications/notify-users";
import { readPaper } from "../schemas/papers";
import { defineJob } from "./define";

const when = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** Tells everybody who writes it, once, that a test is planned. */
export const tellTest = defineJob({
  name: "papers.tell-test",
  input: z.object({ testId: z.string() }),

  async run({ testId }, { db }) {
    const test = await db.attachment.findUnique({
      where: { id: testId, attachmentType: "TEST" },
      select: {
        title: true,
        opensAt: true,
        dueDate: true,
        paper: true,
        course: {
          select: {
            isPublished: true,
            enrolledUsers: {
              where: { user: { role: "STUDENT" } },
              select: { user: { select: { id: true, username: true } } },
              distinct: ["username"],
            },
          },
        },
      },
    });
    // Taken back meanwhile, or over already.
    if (!test?.opensAt || !test.course?.isPublished) return;
    if (test.dueDate && test.dueDate < new Date()) return;
    const { only } = readPaper(test.paper);
    await notifyUsers(
      db,
      "ASSIGNMENT_CREATED",
      `test-planned:${testId}`,
      test.course.enrolledUsers
        .filter(({ user }) => !only || only.includes(user.username))
        .map(({ user }) => ({
          userId: user.id,
          title: "A test is planned",
          body: `${test.title}, ${when.format(test.opensAt!)}`,
          url: `/tests/detail?id=${testId}`,
        })),
    );
  },
});
