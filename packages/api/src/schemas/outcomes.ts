import { z } from "zod";

import { areRules, OUTCOME_LIMITS } from "@tutly/utils/papers";

import { courseIdSchema, idSchema } from "./common";

const count = z.number().int();
const outcomeNumber = count.min(1).max(1_000);
const words = z.string().trim().min(1).max(OUTCOME_LIMITS.words);

export const outcomeRulesSchema = z
  .object({ answer: count, levels: z.tuple([count, count, count]) })
  .refine(areRules, "The levels have to go up, from 1 to 100 percent");

/** `Course.outcomes`. */
export const storedOutcomesSchema = z.object({
  /** A number stays with its words, also when another one is deleted. */
  list: z.array(z.object({ number: outcomeNumber, text: z.string() })),
  /** By question or exercise, `null`: to none, whatever the question says. */
  of: z.record(z.string(), outcomeNumber.nullable()),
  rules: outcomeRulesSchema.optional(),
});

export const courseOutcomesSchema = z.object({
  rules: outcomeRulesSchema,
  canChangeRules: z.boolean(),
  outcomes: storedOutcomesSchema.shape.list,
  /** Of every planned test, in the order of the papers. */
  questions: z.array(
    z.object({
      /** The same in every test that uses it. */
      id: z.string(),
      text: z.string(),
      test: z.object({ id: z.string(), title: z.string() }),
      number: count,
      /** Not everybody gets it. */
      isPicked: z.boolean(),
      /** Mostly one. It counts for each of them. */
      outcomes: z.array(outcomeNumber),
      answered: count,
      reached: count,
    }),
  ),
});

export const saveOutcomesInput = z.object({
  courseId: courseIdSchema,
  outcomes: z
    .array(z.object({ number: outcomeNumber.optional(), text: words }))
    .max(OUTCOME_LIMITS.count),
});

export const setOutcomeInput = z.object({
  courseId: courseIdSchema,
  questionId: idSchema,
  outcome: outcomeNumber.nullable(),
});

export type StoredOutcomes = z.infer<typeof storedOutcomesSchema>;
export type CourseOutcomes = z.infer<typeof courseOutcomesSchema>;
export type SaveOutcomes = z.output<typeof saveOutcomesInput>;
export type SetOutcome = z.output<typeof setOutcomeInput>;
