import { z } from "zod";

import {
  courseProcedure,
  memberProcedure,
  notBuilt,
} from "../lib/engagement/procedures";
import { daySchema } from "../schemas/engagement";
import { setSchema } from "../schemas/questions";
import { createTRPCRouter } from "../trpc";

export const revisionRouter = createTRPCRouter({
  due: memberProcedure("question", "read", "engagement.revision")
    .output(
      z.object({ count: z.number().int().max(10), minutes: z.number().int() }),
    )
    .query(notBuilt),

  /** Today's set, created on the first call. */
  start: memberProcedure("question", "answer", "engagement.revision")
    .output(setSchema)
    .mutation(notBuilt),

  topics: courseProcedure("question", "read", "engagement.revision")
    .output(
      z.array(
        z.object({
          topic: z.string(),
          level: z.enum(["STRONG", "GETTING_THERE", "NEEDS_WORK"]),
          answered: z.number().int(),
        }),
      ),
    )
    .query(notBuilt),

  /** `null` when no exam is coming up. */
  examPlan: courseProcedure("question", "read", "engagement.examPlan")
    .output(
      z
        .object({
          name: z.string(),
          startsOn: daySchema,
          topics: z.array(z.string()),
          days: z.array(
            z.object({
              day: daySchema,
              minutes: z.number().int().max(45),
              steps: z.array(
                z.object({
                  kind: z.enum(["RECAP", "CHAPTER", "REVISION", "ASSIGNMENT"]),
                  refId: z.string(),
                  title: z.string(),
                  isDone: z.boolean(),
                }),
              ),
            }),
          ),
        })
        .nullable(),
    )
    .query(notBuilt),
});
