import { z } from "zod";

import { openExercise } from "../lib/exercises/access";
import { endTest, giveTime, letIn, tellEverybody } from "../lib/papers/act";
import { copyTest, tryTest } from "../lib/papers/again";
import { answersToRead, giveMarks } from "../lib/papers/by-hand";
import {
  correctAnswer,
  countAgain,
  keepAnswer,
} from "../lib/papers/corrections";
import { addExercise } from "../lib/papers/exercises";
import { testFront } from "../lib/papers/front";
import { decideLate, sendLate } from "../lib/papers/late";
import { staffTests, studentTests } from "../lib/papers/lists";
import { releaseResults } from "../lib/papers/release";
import { testResults } from "../lib/papers/results";
import { lookIntoRoom, studentRecord } from "../lib/papers/room";
import { aroundTest, deleteTest, getTest, saveTest } from "../lib/papers/setup";
import { myResult, studentTest } from "../lib/papers/student-test";
import { enterTest, saveWork } from "../lib/papers/write";
import { idSchema, usernameSchema } from "../schemas/common";
import {
  changesSchema,
  lateSchema,
  seatSchema,
  testInputSchema,
} from "../schemas/papers";
import {
  createTRPCRouter,
  mentorProcedure,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

const testIdInput = z.object({ testId: idSchema });

const oneStudent = testIdInput.extend({ username: usernameSchema });

const minutesSchema = z.number().int().max(240);

const workSchema = z.object({
  sittingId: idSchema,
  tab: seatSchema.shape.tab,
  changes: changesSchema,
});

/** Timed tests. Every rule is in `lib/papers`. */
export const papersRouter = createTRPCRouter({
  /** For staff: every test with who writes and what is left to do. */
  list: mentorProcedure
    .input(z.object({ courseId: idSchema.optional() }))
    .query(({ ctx, input }) => staffTests(ctx, input)),

  /** For a student: what is planned, open and done. */
  mine: protectedProcedure
    .input(z.object({ courseId: idSchema.optional() }))
    .query(({ ctx, input }) => studentTests(ctx, input)),

  /** As a student sees it, with nothing stored. */
  tryTest: permissionProcedure("assignment", "update")
    .input(testIdInput)
    .query(({ ctx, input }) => tryTest(ctx, input.testId)),

  /** A draft with the same questions, also for those who were absent. */
  copyTest: permissionProcedure("assignment", "create")
    .input(testIdInput.extend({ onlyAbsent: z.boolean().default(false) }))
    .mutation(({ ctx, input }) => copyTest(ctx, input)),

  /** Makes a test or changes it. Without `opensAt` it stays a draft. */
  saveTest: permissionProcedure("assignment", "update")
    .input(testInputSchema)
    .mutation(({ ctx, input }) => saveTest(ctx, input)),

  getTest: permissionProcedure("assignment", "update")
    .input(testIdInput)
    .query(({ ctx, input }) => getTest(ctx, input.testId)),

  /** For setting up a test: the students, and the network of the teacher. */
  around: permissionProcedure("assignment", "update")
    .input(z.object({ courseId: idSchema }))
    .query(({ ctx, input }) => aroundTest(ctx, input.courseId)),

  /** Copies a coding exercise into a test. Then save the test with it. */
  addExercise: permissionProcedure("assignment", "update")
    .input(testIdInput.extend({ exerciseId: idSchema }))
    .mutation(({ ctx, input }) =>
      addExercise(ctx, input, (id) => openExercise(ctx, id)),
    ),

  deleteTest: permissionProcedure("assignment", "delete")
    .input(testIdInput)
    .mutation(({ ctx, input }) => deleteTest(ctx, input.testId)),

  /**
   * The live view. Send back `mark` as `since` to get only what has changed.
   * A mentor sees the own students and helps them one by one.
   */
  room: mentorProcedure
    .input(testIdInput.extend({ since: z.string().max(80).optional() }))
    .query(({ ctx, input }) => lookIntoRoom(ctx, input)),

  studentRecord: mentorProcedure
    .input(oneStudent)
    .query(({ ctx, input }) => studentRecord(ctx, input)),

  /** Without a name everybody gets it, also those who have not started. */
  giveTime: mentorProcedure
    .input(
      testIdInput.extend({
        username: usernameSchema.optional(),
        minutes: minutesSchema.min(1),
      }),
    )
    .mutation(({ ctx, input }) => giveTime(ctx, input)),

  /** Lets a student go on with another device, or again after the end. */
  letIn: mentorProcedure
    .input(oneStudent.extend({ minutes: minutesSchema.min(0) }))
    .mutation(({ ctx, input }) => letIn(ctx, input)),

  /** Without a name the test ends for everybody. */
  end: mentorProcedure
    .input(testIdInput.extend({ username: usernameSchema.optional() }))
    .mutation(({ ctx, input }) => endTest(ctx, input)),

  tell: mentorProcedure
    .input(testIdInput.extend({ text: z.string().trim().min(1).max(500) }))
    .mutation(({ ctx, input }) => tellEverybody(ctx, input)),

  /** Marks of everybody in roll-number order, and how each question went. */
  results: mentorProcedure
    .input(testIdInput)
    .query(({ ctx, input }) => testResults(ctx, input.testId)),

  studentTest: mentorProcedure
    .input(oneStudent)
    .query(({ ctx, input }) => studentTest(ctx, input)),

  answersToRead: mentorProcedure
    .input(testIdInput.extend({ item: idSchema }))
    .query(({ ctx, input }) => answersToRead(ctx, input)),

  /** In hundredths of a mark, `null` takes them back. */
  giveMarks: mentorProcedure
    .input(
      testIdInput.extend({
        sittingId: idSchema,
        number: z.number().int().min(1),
        points: z.number().int().min(0).nullable(),
        note: z.string().trim().max(1_000).optional(),
      }),
    )
    .mutation(({ ctx, input }) => giveMarks(ctx, input)),

  /** Another right option for this test alone. First as a preview. */
  correctAnswer: permissionProcedure("assignment", "evaluate")
    .input(
      testIdInput.extend({
        item: idSchema,
        right: z.array(z.number().int().min(0)).min(1).max(10),
        isPreview: z.boolean(),
      }),
    )
    .mutation(({ ctx, input }) => correctAnswer(ctx, input)),

  /** Takes the note "check the answer" away. */
  keepAnswer: permissionProcedure("assignment", "evaluate")
    .input(testIdInput.extend({ item: idSchema }))
    .mutation(({ ctx, input }) => keepAnswer(ctx, input)),

  /** After a question was corrected in the bank. */
  countAgain: permissionProcedure("assignment", "evaluate")
    .input(testIdInput.extend({ isPreview: z.boolean().default(false) }))
    .mutation(({ ctx, input }) => countAgain(ctx, input)),

  /** Whether answers that came after the end count. */
  decideLate: permissionProcedure("assignment", "evaluate")
    .input(oneStudent.extend({ isCounted: z.boolean() }))
    .mutation(({ ctx, input }) => decideLate(ctx, input)),

  release: permissionProcedure("assignment", "evaluate")
    .input(testIdInput.extend({ marks: z.boolean(), answers: z.boolean() }))
    .mutation(({ ctx, input }) => releaseResults(ctx, input)),

  /** For a student: `null` until the marks are released. */
  myResult: protectedProcedure
    .input(testIdInput)
    .query(({ ctx, input }) => myResult(ctx, input.testId)),

  /** For a student: the rules before the start, and what happened afterwards. */
  front: protectedProcedure
    .input(testIdInput)
    .query(({ ctx, input }) => testFront(ctx, input.testId)),

  /** Starts the test or goes on with it, on this device and in this window. */
  enter: protectedProcedure
    .input(testIdInput.extend({ seat: seatSchema }))
    .mutation(({ ctx, input }) => enterTest(ctx, input)),

  /**
   * Saves what has changed. Without changes it only says that the page is still
   * open, and brings a new end or a message of the teacher.
   */
  save: protectedProcedure
    .input(workSchema)
    .mutation(({ ctx, input }) => saveWork(ctx, input)),

  /** What was written without internet and arrives after the end. */
  sendLate: protectedProcedure
    .input(lateSchema.extend({ sittingId: idSchema }))
    .mutation(({ ctx, input }) => sendLate(ctx, input)),

  /** With the last changes, so that nothing is lost between two calls. */
  handIn: protectedProcedure
    .input(workSchema.extend({ isTimeOver: z.boolean().default(false) }))
    .mutation(({ ctx, input }) => saveWork(ctx, { ...input, handIn: true })),
});
