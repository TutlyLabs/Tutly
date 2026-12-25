import { z } from "zod";

import { QuestionType } from "@tutly/db/browser";

import { idSchema } from "./common";

export const optionSchema = z.object({ id: idSchema, text: z.string().min(1) });
/** Option ids: one for a single choice, several to pick, in order to sort. */
export const choiceSchema = z.array(idSchema).min(1).max(20);

export const topicSchema = z.string().trim().min(1).max(80);

/** What a student sees before answering. The answer is never part of it. */
export const shownQuestionSchema = z.object({
  id: z.string(),
  type: z.enum(QuestionType),
  topic: z.string(),
  prompt: z.string(),
  code: z.string().nullable(),
  codeLanguage: z.string().nullable(),
  options: z.array(optionSchema),
});

export const outcomeSchema = z.object({
  choice: choiceSchema,
  correct: z.boolean(),
  correctChoice: choiceSchema,
  explanation: z.string(),
  /** Source and licence, for questions whose licence asks for it. */
  credit: z.string().nullable(),
  points: z.number().int(),
  /** The class that taught it. */
  class: z.object({ id: z.string(), title: z.string() }).nullable(),
});

export const setSchema = z.object({
  setId: z.string(),
  courseId: z.string().nullable(),
  closesAt: z.date().nullable(),
  /** A practice set starts with one question and grows up to this many. */
  total: z.number().int(),
  questions: z.array(
    z.object({
      question: shownQuestionSchema,
      outcome: outcomeSchema.nullable(),
    }),
  ),
});
