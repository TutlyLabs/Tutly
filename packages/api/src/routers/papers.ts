import { z } from "zod";

import { testFront } from "../lib/papers/front";
import { deleteTest, getTest, saveTest } from "../lib/papers/setup";
import { enterTest, saveWork } from "../lib/papers/write";
import { idSchema } from "../schemas/common";
import { changesSchema, seatSchema, testInputSchema } from "../schemas/papers";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

const testIdInput = z.object({ testId: idSchema });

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
