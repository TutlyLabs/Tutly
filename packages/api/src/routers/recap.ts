import { z } from "zod";

import { ClassRating, RecapStatus } from "@tutly/db/browser";

import { classProcedure, notBuilt } from "../lib/engagement/procedures";
import { okSchema } from "../schemas/engagement";
import { createTRPCRouter } from "../trpc";

const FEATURE = "engagement.recap";

const pointSchema = z.object({
  text: z.string().trim().min(1).max(300),
  atSec: z.number().int().min(0).nullable(),
});

const recapSchema = z.object({
  points: z.array(pointSchema).max(10),
  text: z.string().max(5000).nullable(),
  status: z.enum(RecapStatus),
  isGenerated: z.boolean(),
});

export const recapRouter = createTRPCRouter({
  /** Students receive it only once it is published. */
  get: classProcedure("recap", "read", FEATURE)
    .output(
      z.object({
        recap: recapSchema.nullable(),
        myRating: z.enum(ClassRating).nullable(),
      }),
    )
    .query(notBuilt),

  draft: classProcedure("recap", "draft", FEATURE, "manage")
    .output(recapSchema)
    .mutation(notBuilt),

  save: classProcedure("recap", "publish", FEATURE, "manage")
    .input(recapSchema.pick({ points: true, text: true, status: true }))
    .output(recapSchema)
    .mutation(notBuilt),

  rate: classProcedure("recap", "rate", FEATURE)
    .input(
      z.object({
        rating: z.enum(ClassRating),
        topic: z.string().trim().max(80).optional(),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  /** Totals only, and `null` under five answers. */
  ratings: classProcedure("recap", "draft", FEATURE, "manage")
    .output(
      z
        .object({
          clear: z.number().int(),
          partly: z.number().int(),
          lost: z.number().int(),
          topics: z.array(
            z.object({ topic: z.string(), count: z.number().int() }),
          ),
        })
        .nullable(),
    )
    .query(notBuilt),
});
