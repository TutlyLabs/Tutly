import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { ActionsOf, Resource } from "@tutly/auth/permissions";
import { recogniseLink } from "@tutly/utils/video-link";

import {
  requireClassManageAccess,
  requireCourseReadAccess,
} from "../lib/authorization";
import { changeChapters } from "../lib/classroom/chapters";
import { classMap } from "../lib/classroom/class-map";
import { classPage } from "../lib/classroom/class-page";
import { lookUp } from "../lib/classroom/look-up";
import { markDone, markOpened } from "../lib/classroom/record";
import {
  chapterSchema,
  chaptersSchema,
  classMapSchema,
  classPageSchema,
} from "../schemas/classroom";
import { classIdSchema, courseIdSchema } from "../schemas/common";
import { createTRPCRouter, permissionProcedure } from "../trpc";

/** Refuses outsiders before looking at the rest of the input. */
const inClass = <R extends Resource>(resource: R, action: ActionsOf<R>) =>
  permissionProcedure(resource, action)
    .input(z.object({ classId: classIdSchema }))
    .use(async ({ ctx, input, next }) => {
      const cls = await ctx.db.class.findUnique({
        where: { id: input.classId },
        select: { courseId: true, videoId: true },
      });
      if (!cls?.courseId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
      }
      await requireCourseReadAccess(ctx, cls.courseId);
      return next({ ctx: { courseId: cls.courseId, videoId: cls.videoId } });
    });

const inCourse = <R extends Resource>(resource: R, action: ActionsOf<R>) =>
  permissionProcedure(resource, action)
    .input(z.object({ courseId: courseIdSchema }))
    .use(async ({ ctx, input, next }) => {
      await requireCourseReadAccess(ctx, input.courseId);
      return next();
    });

/** For those who run the course of the class. */
const ofStaff = permissionProcedure("class", "update")
  .input(z.object({ classId: classIdSchema }))
  .use(async ({ ctx, input, next }) => {
    await requireClassManageAccess(ctx, input.classId);
    const { videoId } = await ctx.db.class.findUniqueOrThrow({
      where: { id: input.classId },
      select: { videoId: true },
    });
    return next({ ctx: { videoId } });
  });

export const classPageRouter = createTRPCRouter({
  /** What a pasted link is, before it becomes a class. */
  lookUpLink: permissionProcedure("class", "create")
    .input(z.object({ link: z.string().max(2_000) }))
    .query(async ({ input }) => {
      const link = recogniseLink(input.link);
      return { link, ...(await lookUp(link)) };
    }),

  /** Replaces all chapters. An empty list removes them. */
  setChapters: ofStaff
    .input(z.object({ chapters: chaptersSchema }))
    .mutation(({ ctx, input }) =>
      changeChapters(ctx.db, ctx.videoId, () => input.chapters),
    ),

  /** One more while watching. At the same second it takes the place of the old. */
  addChapter: ofStaff
    .input(chapterSchema)
    .mutation(({ ctx, input: { at, title } }) =>
      changeChapters(ctx.db, ctx.videoId, (chapters) => [
        { at, title },
        ...chapters,
      ]),
    ),

  /** The class, its video and its place. Notes and attendance are the caller's. */
  get: inClass("class", "read")
    .output(classPageSchema)
    .query(({ ctx, input }) =>
      classPage(ctx.db, ctx.session.user, {
        courseId: ctx.courseId,
        classId: input.classId,
      }),
    ),

  /** Every class of the course in order, with the caller's own record. */
  map: inCourse("class", "list")
    .output(classMapSchema)
    .query(({ ctx, input }) =>
      classMap(ctx.db, ctx.session.user, input.courseId),
    ),

  /** Call it when the page is really on screen; repeating it is harmless. */
  open: inClass("video", "progress")
    .output(z.object({ openedAt: z.date() }))
    .mutation(async ({ ctx }) => ({
      openedAt: await markOpened(ctx.db, ctx.session.user.id, ctx.videoId),
    })),

  /** "Mark as done", the student's own word. */
  setDone: inClass("video", "progress")
    .input(z.object({ done: z.boolean() }))
    .output(z.object({ doneAt: z.date().nullable() }))
    .mutation(async ({ ctx, input }) => {
      const { id } = ctx.session.user;
      return { doneAt: await markDone(ctx.db, id, ctx.videoId, input.done) };
    }),
});
