import { z } from "zod";

import { endTest, giveTime, letIn, tellEverybody } from "../lib/papers/act";
import { testFront } from "../lib/papers/front";
import { lookIntoRoom, studentRecord } from "../lib/papers/room";
import { deleteTest, getTest, saveTest } from "../lib/papers/setup";
import { enterTest, saveWork } from "../lib/papers/write";
import { idSchema, usernameSchema } from "../schemas/common";
import { changesSchema, seatSchema, testInputSchema } from "../schemas/papers";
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
  /** Makes a test or changes it. Without `opensAt` it stays a draft. */
  saveTest: permissionProcedure("assignment", "update")
    .input(testInputSchema)
    .mutation(({ ctx, input }) => saveTest(ctx, input)),

  getTest: permissionProcedure("assignment", "update")
    .input(testIdInput)
    .query(({ ctx, input }) => getTest(ctx, input.testId)),

  deleteTest: permissionProcedure("assignment", "delete")
    .input(testIdInput)
    .mutation(({ ctx, input }) => deleteTest(ctx, input.testId)),

  /**
   * The live view. Send back `mark` as `since` to get only what has changed.
   * A mentor sees the own students.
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

  /** With the last changes, so that nothing is lost between two calls. */
  handIn: protectedProcedure
    .input(workSchema)
    .mutation(({ ctx, input }) => saveWork(ctx, { ...input, handIn: true })),
});
