import { z } from "zod";

import { memberProcedure, notBuilt } from "../lib/engagement/procedures";
import { daySchema } from "../schemas/engagement";
import { createTRPCRouter } from "../trpc";

const placeSchema = z.object({
  courseId: z.string(),
  courseTitle: z.string(),
  title: z.string(),
});

export const todayRouter = createTRPCRouter({
  /** At most three items, most urgent first. Done items stay until midnight. */
  get: memberProcedure("dashboard", "read", "engagement.today")
    .output(
      z.object({
        day: daySchema,
        holiday: z.string().nullable(),
        items: z
          .array(
            placeSchema.extend({
              kind: z.enum([
                "CLASS_LIVE",
                "ASSIGNMENT_DUE",
                "DAILY_QUESTION",
                "MISSED_CLASS",
                "NEW_SCORE",
                "REVISION",
                "NEXT_CLASS",
              ]),
              refId: z.string(),
              /** Class start or due date. */
              at: z.date().nullable(),
              isDone: z.boolean(),
            }),
          )
          .max(3),
        nextClass: placeSchema
          .extend({ classId: z.string(), startsAt: z.date() })
          .nullable(),
        isNewStudent: z.boolean(),
      }),
    )
    .query(notBuilt),
});
