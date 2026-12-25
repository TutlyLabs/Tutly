import { z } from "zod";

import { DoubtStatus } from "@tutly/db/browser";

import {
  classProcedure,
  memberProcedure,
  notBuilt,
} from "../lib/engagement/procedures";
import { idSchema } from "../schemas/common";
import { okSchema, personSchema } from "../schemas/engagement";
import { createTRPCRouter } from "../trpc";

const FEATURE = "engagement.classQuestions";

const answerSchema = z.object({
  id: z.string(),
  text: z.string(),
  author: personSchema,
  isStaff: z.boolean(),
  isAccepted: z.boolean(),
  createdAt: z.date(),
});

const questionSchema = z.object({
  id: z.string(),
  classId: z.string(),
  title: z.string(),
  text: z.string().nullable(),
  positionSec: z.number().int().nullable(),
  status: z.enum(DoubtStatus),
  /** `null` for classmates when the asker hid their name. */
  author: personSchema.nullable(),
  isMine: z.boolean(),
  votes: z.number().int(),
  hasMyVote: z.boolean(),
  answers: z.array(answerSchema),
  createdAt: z.date(),
});

const textSchema = z.string().trim().min(1).max(5000);

/** Questions about a moment of a class, stored as `Doubt` and `Response`. */
export const classQuestionsRouter = createTRPCRouter({
  list: classProcedure("doubt", "list", FEATURE)
    .input(z.object({ sort: z.enum(["TIME", "VOTES"]).default("TIME") }))
    .output(z.array(questionSchema))
    .query(notBuilt),

  similar: classProcedure("doubt", "list", FEATURE)
    .input(z.object({ title: z.string().trim().min(3).max(200) }))
    .output(z.array(questionSchema).max(5))
    .query(notBuilt),

  ask: classProcedure("doubt", "create", FEATURE)
    .input(
      z.object({
        title: z.string().trim().min(3).max(200),
        text: textSchema.optional(),
        positionSec: z.number().int().min(0).optional(),
        hideName: z.boolean().default(false),
      }),
    )
    .output(questionSchema)
    .mutation(notBuilt),

  answer: memberProcedure("doubt", "respond", FEATURE)
    .input(z.object({ questionId: idSchema, text: textSchema }))
    .output(answerSchema)
    .mutation(notBuilt),

  vote: memberProcedure("doubt", "vote", FEATURE)
    .input(z.object({ questionId: idSchema, on: z.boolean() }))
    .output(okSchema)
    .mutation(notBuilt),

  /** The asker, a mentor or staff. `null` takes the acceptance back. */
  accept: memberProcedure("doubt", "accept", FEATURE)
    .input(z.object({ questionId: idSchema, answerId: idSchema.nullable() }))
    .output(okSchema)
    .mutation(notBuilt),

  report: memberProcedure("doubt", "read", FEATURE)
    .input(
      z.object({
        kind: z.enum(["DOUBT", "RESPONSE"]),
        id: idSchema,
        reason: z.string().max(300).optional(),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  hide: memberProcedure("doubt", "moderate", FEATURE)
    .input(
      z.object({
        kind: z.enum(["DOUBT", "RESPONSE"]),
        id: idSchema,
        hidden: z.boolean(),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  merge: memberProcedure("doubt", "moderate", FEATURE)
    .input(z.object({ questionId: idSchema, intoId: idSchema }))
    .output(okSchema)
    .mutation(notBuilt),
});
