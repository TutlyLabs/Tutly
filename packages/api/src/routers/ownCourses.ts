import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { idempotencyKeySchema, idempotentId } from "../lib/idempotency";
import { lookUpVideos } from "../lib/own-course/look-up";
import { ownCoursePage, ownCourses } from "../lib/own-course/read";
import {
  shareCourse,
  sharedCourse,
  stopSharingCourse,
  takeCourse,
} from "../lib/own-course/share";
import {
  changeOwnCourse,
  createOwnCourse,
  deleteOwnCourse,
} from "../lib/own-course/write";
import { ownerProcedure } from "../lib/owner-procedure";
import { courseIdSchema } from "../schemas/common";
import { okSchema } from "../schemas/engagement";
import {
  changeOwnCourseSchema,
  createOwnCourseSchema,
  foundVideoSchema,
  lookUpSchema,
  ownCoursePageSchema,
  ownCourseRowSchema,
  sharedCourseSchema,
} from "../schemas/own-course";
import { createTRPCRouter, publicProcedure } from "../trpc";

/** Staff have the courses of the college, which others see. */
const studentProcedure = ownerProcedure.use(({ ctx, next }) => {
  if (ctx.session.user.role !== "STUDENT") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Own courses are for students",
    });
  }
  return next();
});

const courseInput = z.object({ courseId: courseIdSchema });
const madeSchema = z.object({ id: z.string() });
const keySchema = z.string().min(1).max(80);
const ok = { ok: true as const };

/** Courses that students make for themselves. See docs/own-courses.md. */
export const ownCoursesRouter = createTRPCRouter({
  list: studentProcedure
    .output(z.array(ownCourseRowSchema))
    .query(({ ctx }) => ownCourses(ctx.db, ctx.session.user.id)),

  get: studentProcedure
    .input(courseInput)
    .output(ownCoursePageSchema)
    .query(({ ctx, input }) =>
      ownCoursePage(ctx.db, ctx.session.user.id, input.courseId),
    ),

  /** Name and channel of pasted links, in the same order. */
  lookUp: studentProcedure
    .input(lookUpSchema)
    .output(z.array(foundVideoSchema))
    .query(({ input }) => lookUpVideos(input.links)),

  create: studentProcedure
    .input(
      createOwnCourseSchema.extend({ idempotencyKey: idempotencyKeySchema }),
    )
    .output(madeSchema)
    .mutation(({ ctx, input: { idempotencyKey: key, ...input } }) => {
      const { id: userId } = ctx.session.user;
      const id = key && idempotentId(userId, "ownCourses.create", key);
      return createOwnCourse(ctx.db, userId, { ...input, id });
    }),

  change: studentProcedure
    .input(changeOwnCourseSchema)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await changeOwnCourse(ctx.db, ctx.session.user.id, input);
      return ok;
    }),

  remove: studentProcedure
    .input(courseInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await deleteOwnCourse(ctx.db, ctx.session.user.id, input.courseId);
      return ok;
    }),

  /** Makes a link to the classes, or gives the one there is. */
  share: studentProcedure
    .input(courseInput)
    .output(z.object({ key: z.string() }))
    .mutation(({ ctx, input }) =>
      shareCourse(ctx.db, ctx.session.user.id, input.courseId),
    ),

  stopSharing: studentProcedure
    .input(courseInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await stopSharingCourse(ctx.db, ctx.session.user.id, input.courseId);
      return ok;
    }),

  /** For everybody who has the link, also without an account. */
  shared: publicProcedure
    .input(z.object({ key: keySchema }))
    .output(sharedCourseSchema)
    .query(({ ctx, input }) => sharedCourse(ctx.db, input.key)),

  /** Makes an own copy of a shared course, at zero. */
  take: studentProcedure
    .input(
      createOwnCourseSchema.pick({ perWeek: true }).extend({
        key: keySchema,
        idempotencyKey: idempotencyKeySchema,
      }),
    )
    .output(madeSchema)
    .mutation(({ ctx, input: { idempotencyKey, ...input } }) => {
      const { id: userId } = ctx.session.user;
      const id =
        idempotencyKey &&
        idempotentId(userId, "ownCourses.take", idempotencyKey);
      return takeCourse(ctx.db, userId, { ...input, id });
    }),
});
