import { z } from "zod";

import { courseProcedure, notBuilt } from "../lib/engagement/procedures";
import { daySchema } from "../schemas/engagement";
import { createTRPCRouter } from "../trpc";

export const examPlanRouter = createTRPCRouter({
  /** `null` when no exam is coming up. */
  get: courseProcedure("course", "read", "engagement.examPlan")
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
                  kind: z.enum(["RECAP", "CHAPTER", "ASSIGNMENT"]),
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
