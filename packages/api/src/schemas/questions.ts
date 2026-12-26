import { z } from "zod";

import { PAPER_LIMITS, QUESTION_KINDS } from "@tutly/utils/papers";

import { idSchema, paginationSchema } from "./common";
import { questionContentSchema } from "./papers";

export const MOST_IN_ONE_IMPORT = 500;

const shortText = z.string().trim().max(120);
/** An empty field is the same as none. */
const optionalText = shortText
  .transform((value) => value || null)
  .nullable()
  .default(null);

export const difficultySchema = z.enum(["EASY", "MEDIUM", "HARD"]);

/** Everything beside the question itself. */
const aboutSchema = z.object({
  /** In hundredths of a mark. */
  points: z.number().int().min(1).max(PAPER_LIMITS.points).default(100),
  subject: optionalText,
  topic: optionalText,
  difficulty: difficultySchema.default("MEDIUM"),
  outcome: optionalText,
  level: optionalText,
});

export const saveQuestionSchema = aboutSchema.extend({
  /** Without it a new question is made. */
  id: idSchema.optional(),
  content: questionContentSchema,
  isShared: z.boolean().default(true),
  /**
   * For a question that students have answered: `fix` corrects it in those
   * tests too, `copy` leaves them alone and makes a new question.
   */
  mode: z.enum(["fix", "copy"]).optional(),
});

export const importQuestionsSchema = z.object({
  questions: z
    .array(aboutSchema.extend({ content: questionContentSchema }))
    .min(1)
    .max(MOST_IN_ONE_IMPORT),
  isShared: z.boolean().default(true),
  /** Also those that are in the bank already. */
  withDoubles: z.boolean().default(false),
});

const filterSchema = z.object({
  search: z.string().trim().max(100).optional(),
  subject: shortText.optional(),
  topic: shortText.optional(),
  kind: z.enum(QUESTION_KINDS).optional(),
  difficulty: difficultySchema.optional(),
  onlyMine: z.boolean().default(false),
  isArchived: z.boolean().default(false),
});

export const listQuestionsSchema = paginationSchema.extend(filterSchema.shape);
export const chooseQuestionsSchema = filterSchema;

export type SaveQuestion = z.output<typeof saveQuestionSchema>;
export type ImportQuestions = z.output<typeof importQuestionsSchema>;
export type QuestionFilter = z.output<typeof filterSchema>;
