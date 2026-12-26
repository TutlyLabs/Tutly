import { z } from "zod";

import {
  archiveQuestions,
  bankTopics,
  chooseQuestions,
  findDoubles,
  getQuestion,
  importQuestions,
  listQuestions,
  saveQuestion,
  undoImport,
} from "../lib/questions/bank";
import { idSchema } from "../schemas/common";
import {
  chooseQuestionsSchema,
  importQuestionsSchema,
  listQuestionsSchema,
  MOST_IN_ONE_IMPORT,
  saveQuestionSchema,
} from "../schemas/questions";
import { createTRPCRouter, permissionProcedure } from "../trpc";

const teacherProcedure = permissionProcedure("assignment", "update");

/** The questions of a college, used in many tests and years. */
export const questionsRouter = createTRPCRouter({
  list: teacherProcedure
    .input(listQuestionsSchema)
    .query(({ ctx, input }) => listQuestions(ctx, input)),

  /** Subjects and topics with the number of their questions. */
  topics: teacherProcedure.query(({ ctx }) => bankTopics(ctx)),

  /** The ids of everything that fits, at most as many as a test can have. */
  choose: teacherProcedure
    .input(chooseQuestionsSchema)
    .query(({ ctx, input }) => chooseQuestions(ctx, input)),

  /** With the right answer, and the tests it is used in. */
  get: teacherProcedure
    .input(z.object({ id: idSchema }))
    .query(({ ctx, input }) => getQuestion(ctx, input.id)),

  /**
   * `ANSWERED` means that students have answered it: ask whether to correct it
   * everywhere or to make a new one, and send `mode`.
   */
  save: teacherProcedure
    .input(saveQuestionSchema)
    .mutation(({ ctx, input }) => saveQuestion(ctx, input)),

  archive: teacherProcedure
    .input(
      z.object({
        ids: z.array(idSchema).min(1).max(MOST_IN_ONE_IMPORT),
        isArchived: z.boolean(),
      }),
    )
    .mutation(({ ctx, input }) => archiveQuestions(ctx, input)),

  /** For the preview of an import, by `fingerprintOf`. */
  findDoubles: teacherProcedure
    .input(
      z.object({
        fingerprints: z.array(z.string().max(40)).max(MOST_IN_ONE_IMPORT),
      }),
    )
    .query(({ ctx, input }) => findDoubles(ctx, input.fingerprints)),

  import: teacherProcedure
    .input(importQuestionsSchema)
    .mutation(({ ctx, input }) => importQuestions(ctx, input)),

  undoImport: teacherProcedure
    .input(z.object({ importId: idSchema }))
    .mutation(({ ctx, input }) => undoImport(ctx, input.importId)),
});
