import { z } from "zod";

import { ContestStatus } from "@tutly/db/browser";

import {
  courseProcedure,
  memberProcedure,
  notBuilt,
} from "../lib/engagement/procedures";
import { idSchema } from "../schemas/common";
import { okSchema, rankRowSchema } from "../schemas/engagement";
import { choiceSchema, setSchema } from "../schemas/questions";
import { createTRPCRouter } from "../trpc";

const FEATURE = "engagement.contests";

const contestSchema = z.object({
  id: z.string(),
  courseId: z.string().nullable(),
  title: z.string(),
  status: z.enum(ContestStatus),
  startsAt: z.date(),
  lastEntryAt: z.date(),
  durationMin: z.number().int(),
});

const entrySchema = z.object({
  contest: contestSchema,
  startedAt: z.date(),
  endsAt: z.date(),
  finishedAt: z.date().nullable(),
  set: setSchema,
});

export const contestsRouter = createTRPCRouter({
  list: memberProcedure("contest", "read", FEATURE)
    .output(z.array(contestSchema.extend({ hasEntered: z.boolean() })))
    .query(notBuilt),

  /** Starts the student's own clock; calling it again returns the same entry. */
  enter: memberProcedure("contest", "enter", FEATURE)
    .input(z.object({ contestId: idSchema }))
    .output(entrySchema)
    .mutation(notBuilt),

  /** Can be changed until the entry ends, and never says what was right. */
  answer: memberProcedure("contest", "enter", FEATURE)
    .input(
      z.object({
        contestId: idSchema,
        questionId: idSchema,
        choice: choiceSchema,
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  finish: memberProcedure("contest", "enter", FEATURE)
    .input(z.object({ contestId: idSchema }))
    .output(okSchema)
    .mutation(notBuilt),

  results: memberProcedure("contest", "read", FEATURE)
    .input(z.object({ contestId: idSchema }))
    .output(
      z.object({
        isFinal: z.boolean(),
        top: z.array(rankRowSchema).max(10),
        me: rankRowSchema.nullable(),
        entrants: z.number().int(),
      }),
    )
    .query(notBuilt),

  save: courseProcedure("contest", "manage", FEATURE, "manage")
    .input(
      z.object({
        contestId: idSchema.optional(),
        title: z.string().trim().min(3).max(120),
        startsAt: z.date(),
        lastEntryAt: z.date(),
        durationMin: z.number().int().min(10).max(180).default(45),
        /** Question ids from easy to hard, for each division. */
        divisions: z
          .array(z.object({ questionIds: z.array(idSchema).min(1).max(10) }))
          .min(1)
          .max(2),
      }),
    )
    .output(contestSchema)
    .mutation(notBuilt),

  /** Publishes, cancels, or gives everyone extra time. */
  update: courseProcedure("contest", "manage", FEATURE, "manage")
    .input(
      z.object({
        contestId: idSchema,
        status: z.enum(["SCHEDULED", "CANCELLED", "FINAL"]).optional(),
        extraMinutes: z.number().int().min(0).max(60).optional(),
      }),
    )
    .output(contestSchema)
    .mutation(notBuilt),
});
