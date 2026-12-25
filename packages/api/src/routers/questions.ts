import { z } from "zod";

import {
  QuestionDifficulty,
  QuestionSource,
  QuestionStatus,
  QuestionType,
} from "@tutly/db/browser";

import {
  classProcedure,
  courseProcedure,
  memberProcedure,
  notBuilt,
} from "../lib/engagement/procedures";
import { classIdSchema, idSchema } from "../schemas/common";
import {
  cursorInput,
  daySchema,
  nextCursorSchema,
  okSchema,
  personSchema,
} from "../schemas/engagement";
import {
  choiceSchema,
  optionSchema,
  outcomeSchema,
  setSchema,
  shownQuestionSchema,
  topicSchema,
} from "../schemas/questions";
import { createTRPCRouter, permissionProcedure } from "../trpc";

const draftFields = {
  topic: topicSchema,
  type: z.enum(QuestionType),
  difficulty: z.enum(QuestionDifficulty).default("MEDIUM"),
  prompt: z.string().trim().min(1).max(2000),
  code: z.string().max(5000).nullable().default(null),
  codeLanguage: z.string().max(30).nullable().default(null),
  options: z.array(optionSchema).max(20),
  answer: choiceSchema,
  explanation: z.string().trim().min(1).max(2000),
};

const bankQuestionSchema = shownQuestionSchema.extend({
  familyId: z.string(),
  version: z.number().int(),
  difficulty: z.enum(QuestionDifficulty),
  status: z.enum(QuestionStatus),
  source: z.enum(QuestionSource),
  licence: z.string().nullable(),
  flags: z.array(z.string()),
  answer: choiceSchema,
  explanation: z.string(),
  classId: z.string().nullable(),
  author: personSchema.nullable(),
  answered: z.number().int(),
  correct: z.number().int(),
  updatedAt: z.date(),
});

const STUDIO = "engagement.questionStudio";

export const questionsRouter = createTRPCRouter({
  /** `null` when there is no question today. */
  today: memberProcedure("question", "read", "engagement.dailyQuestion")
    .output(setSchema.extend({ day: daySchema }).nullable())
    .query(notBuilt),

  classCheck: classProcedure("question", "read", "engagement.classCheck")
    .output(setSchema.nullable())
    .query(notBuilt),

  /**
   * One attempt per question in a set; repeating it returns the first. Serves
   * every kind of set, so the handler checks the course with
   * `requireCourseFeature` once it knows the kind.
   */
  answer: permissionProcedure("question", "answer")
    .input(
      z.object({
        setId: idSchema,
        questionId: idSchema,
        choice: choiceSchema,
        tookMs: z.number().int().min(0).optional(),
      }),
    )
    .output(outcomeSchema)
    .mutation(notBuilt),

  /** How others answered; `null` until it may be shown. */
  spread: memberProcedure("question", "read", "engagement.dailyQuestion")
    .input(z.object({ setId: idSchema, questionId: idSchema }))
    .output(
      z
        .object({
          answered: z.number().int(),
          byOption: z.array(
            z.object({ optionId: z.string(), share: z.number() }),
          ),
        })
        .nullable(),
    )
    .query(notBuilt),

  /** "Something is wrong". */
  report: memberProcedure("question", "answer", "engagement.dailyQuestion")
    .input(
      z.object({
        questionId: idSchema,
        reason: z.string().max(300).optional(),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  suggest: courseProcedure("question", "suggest", STUDIO)
    .input(z.object({ ...draftFields, classId: classIdSchema.optional() }))
    .output(z.object({ questionId: z.string() }))
    .mutation(notBuilt),

  practiceTopics: courseProcedure("question", "read", "engagement.practice")
    .output(
      z.array(
        z.object({
          topic: z.string(),
          questions: z.number().int(),
          isOpen: z.boolean(),
        }),
      ),
    )
    .query(notBuilt),

  /** Continues an unfinished set of the same topic. No topic means a mix. */
  startPractice: courseProcedure("question", "answer", "engagement.practice")
    .input(z.object({ topic: topicSchema.optional() }))
    .output(setSchema)
    .mutation(notBuilt),

  list: courseProcedure("question", "list", STUDIO)
    .input(
      cursorInput.extend({
        status: z.enum(QuestionStatus).optional(),
        topic: topicSchema.optional(),
        /** Approved questions this course does not use yet. */
        fromSharedBank: z.boolean().default(false),
      }),
    )
    .output(
      z.object({
        items: z.array(bankQuestionSchema),
        nextCursor: nextCursorSchema,
        /** Days from today that already have an approved question. */
        daysCovered: z.number().int(),
      }),
    )
    .query(notBuilt),

  /** Editing an answered or shared question creates a new version. */
  save: courseProcedure("question", "create", STUDIO, "manage")
    .input(
      z.object({
        ...draftFields,
        questionId: idSchema.optional(),
        /** The `updatedAt` that was edited, to notice a colleague's change. */
        basedOn: z.date().optional(),
        classId: classIdSchema.nullable().default(null),
      }),
    )
    .output(bankQuestionSchema)
    .mutation(notBuilt),

  /** Mentors recommend or reject; publishing needs `publish`. */
  review: courseProcedure("question", "review", STUDIO)
    .input(
      z.object({
        questionId: idSchema,
        decision: z.enum(["RECOMMEND", "REJECT"]),
        note: z.string().max(300).optional(),
      }),
    )
    .output(bankQuestionSchema)
    .mutation(notBuilt),

  publish: courseProcedure("question", "publish", STUDIO, "manage")
    .input(z.object({ questionIds: z.array(idSchema).min(1).max(50) }))
    .output(z.object({ published: z.number().int() }))
    .mutation(notBuilt),

  /** Withdrawing gives everyone who answered full points. */
  retire: courseProcedure("question", "publish", STUDIO, "manage")
    .input(
      z.object({
        questionId: idSchema,
        as: z.enum(["RETIRED", "WITHDRAWN"]),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  addFromBank: courseProcedure("question", "publish", STUDIO, "manage")
    .input(
      z.object({
        questionIds: z.array(idSchema).min(1).max(50),
        classId: classIdSchema.nullable().default(null),
      }),
    )
    .output(z.object({ added: z.number().int() }))
    .mutation(notBuilt),

  calendar: courseProcedure("question", "list", STUDIO)
    .input(z.object({ from: daySchema, to: daySchema }))
    .output(
      z.array(
        z.object({
          day: daySchema,
          question: bankQuestionSchema.nullable(),
          /** Someone has answered, so the day can no longer change. */
          isFixed: z.boolean(),
        }),
      ),
    )
    .query(notBuilt),

  schedule: courseProcedure("question", "publish", STUDIO, "manage")
    .input(z.object({ day: daySchema, questionId: idSchema }))
    .output(okSchema)
    .mutation(notBuilt),

  draft: courseProcedure("question", "draft", STUDIO, "manage")
    .input(
      z.object({
        classId: classIdSchema,
        count: z.number().int().min(1).max(10).default(10),
      }),
    )
    .output(z.object({ drafted: z.number().int() }))
    .mutation(notBuilt),

  import: courseProcedure("question", "import", STUDIO, "manage")
    .input(
      z.object({
        format: z.enum(["CSV", "TEXT"]),
        content: z.string().min(1).max(200_000),
        licence: z.string().max(100).optional(),
        dryRun: z.boolean().default(true),
      }),
    )
    .output(
      z.object({
        valid: z.number().int(),
        problems: z.array(
          z.object({ line: z.number().int(), message: z.string() }),
        ),
      }),
    )
    .mutation(notBuilt),

  /** Topics in use, for pickers. */
  topics: courseProcedure("question", "list", STUDIO)
    .output(z.array(z.string()))
    .query(notBuilt),
});
