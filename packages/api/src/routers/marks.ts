import { z } from "zod";

import {
  canManageCourse,
  requireCourseManageAccess,
  requireCourseReadAccess,
  requireUser,
} from "../lib/authorization";
import { markBook, ownMarks, setMarks } from "../lib/marks/book";
import { deleteColumn, saveColumn } from "../lib/marks/columns";
import { courseIdSchema } from "../schemas/common";
import {
  columnRefSchema,
  markBookSchema,
  markColumnSchema,
  ownMarksSchema,
  saveColumnSchema,
  setMarksSchema,
} from "../schemas/marks";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

const inCourse = z.object({ courseId: courseIdSchema });
const staff = permissionProcedure("report", "read");

export const marksRouter = createTRPCRouter({
  /** A whole course for those who run it. A mentor only reads the own group. */
  book: staff
    .input(inCourse)
    .output(markBookSchema)
    .query(async ({ ctx, input: { courseId } }) => {
      const course = await requireCourseReadAccess(ctx, courseId);
      const user = requireUser(ctx);
      const canType = canManageCourse(user, course);
      const mentorUsername = canType ? undefined : user.username;
      return markBook(ctx.db, { courseId, mentorUsername }, canType);
    }),

  saveColumn: staff
    .input(saveColumnSchema)
    .output(markColumnSchema)
    .mutation(async ({ ctx, input }) => {
      await requireCourseManageAccess(ctx, input.courseId);
      return saveColumn(ctx.db, input);
    }),

  /** Takes every mark in it along. */
  deleteColumn: staff
    .input(columnRefSchema)
    .mutation(async ({ ctx, input: { courseId, columnId } }) => {
      await requireCourseManageAccess(ctx, courseId);
      return deleteColumn(ctx.db, courseId, columnId);
    }),

  set: staff.input(setMarksSchema).mutation(async ({ ctx, input }) => {
    await requireCourseManageAccess(ctx, input.courseId);
    return setMarks(ctx.db, ctx.session.user.id, input);
  }),

  /** The caller's own marks, never those of somebody else. */
  own: protectedProcedure
    .input(inCourse)
    .output(ownMarksSchema)
    .query(async ({ ctx, input: { courseId } }) => {
      await requireCourseReadAccess(ctx, courseId);
      return ownMarks(ctx.db, courseId, ctx.session.user.id);
    }),
});
