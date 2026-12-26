import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
  requireCourseCreateAccess,
  requireCourseDeleteAccess,
  requireCourseManageAccess,
} from "../../lib/authorization";
import { ofTheCollege } from "../../lib/seen-courses";
import { createTRPCRouter, protectedProcedure } from "../../trpc";
import { dryRunSchema, requireGrant, titleSchema } from "./shared";

export const agentCoursesRouter = createTRPCRouter({
  /** Courses the caller created or co-administers, with counts. */
  list: protectedProcedure.query(async ({ ctx }) => {
    const { user } = ctx.session;

    const courses = await ctx.db.course.findMany({
      where: {
        OR: [
          { createdById: user.id },
          { courseAdmins: { some: { id: user.id } } },
          ...ofTheCollege(user),
        ],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        isPublished: true,
        image: true,
        createdAt: true,
        _count: {
          select: {
            classes: true,
            attachments: true,
            enrolledUsers: true,
          },
        },
      },
    });

    return courses.map((course) => ({
      id: course.id,
      title: course.title,
      isPublished: course.isPublished,
      image: course.image,
      createdAt: course.createdAt,
      classCount: course._count.classes,
      assignmentCount: course._count.attachments,
      enrolledCount: course._count.enrolledUsers,
    }));
  }),

  /** Create (omit courseId) or update (pass it), with the web UI's rules. */
  upsert: protectedProcedure
    .input(
      z.object({
        courseId: z.string().optional(),
        title: titleSchema,
        isPublished: z.boolean().optional(),
        image: z.string().trim().url().nullable().optional(),
        dryRun: dryRunSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const isUpdate = Boolean(input.courseId);
      requireGrant(ctx.session, "course", isUpdate ? "update" : "create");

      if (input.courseId) {
        await requireCourseManageAccess(ctx, input.courseId);
      } else {
        requireCourseCreateAccess(ctx);
      }

      if (input.dryRun) {
        return {
          dryRun: true as const,
          action: isUpdate ? ("update" as const) : ("create" as const),
          courseId: input.courseId ?? null,
          title: input.title,
          isPublished: input.isPublished ?? (isUpdate ? "unchanged" : false),
        };
      }

      const { user } = ctx.session;

      if (input.courseId) {
        const updated = await ctx.db.course.update({
          where: { id: input.courseId },
          data: {
            title: input.title,
            ...(input.isPublished !== undefined
              ? { isPublished: input.isPublished }
              : {}),
            ...(input.image !== undefined ? { image: input.image } : {}),
          },
        });

        return {
          dryRun: false as const,
          action: "update" as const,
          course: {
            id: updated.id,
            title: updated.title,
            isPublished: updated.isPublished,
            image: updated.image,
          },
        };
      }

      const created = await ctx.db.course.create({
        data: {
          title: input.title,
          createdById: user.id,
          isPublished: input.isPublished ?? false,
          image: input.image ?? null,
          enrolledUsers: {
            create: {
              username: user.username,
            },
          },
        },
      });

      return {
        dryRun: false as const,
        action: "create" as const,
        course: {
          id: created.id,
          title: created.title,
          isPublished: created.isPublished,
          image: created.image,
        },
      };
    }),

  /**
   * Same rule and effect as the web delete: creator only, and related records
   * are detached (courseId cleared), not deleted.
   */
  delete: protectedProcedure
    .input(z.object({ courseId: z.string(), dryRun: dryRunSchema }))
    .mutation(async ({ ctx, input }) => {
      requireGrant(ctx.session, "course", "delete");
      const { user } = await requireCourseDeleteAccess(ctx, input.courseId);

      const course = await ctx.db.course.findUnique({
        where: { id: input.courseId },
        select: {
          id: true,
          title: true,
          _count: {
            select: {
              classes: true,
              attachments: true,
              enrolledUsers: true,
              doubts: true,
              ScheduleEvent: true,
              chatGroups: true,
            },
          },
        },
      });

      if (!course) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      }

      const impact = {
        courseId: course.id,
        title: course.title,
        detached: {
          classes: course._count.classes,
          assignments: course._count.attachments,
          enrollments: course._count.enrolledUsers,
          doubts: course._count.doubts,
          scheduleEvents: course._count.ScheduleEvent,
          chatGroups: course._count.chatGroups,
        },
      };

      if (input.dryRun) return { dryRun: true as const, impact };

      const { count } = await ctx.db.course.deleteMany({
        where: {
          id: input.courseId,
          OR: [{ createdById: user.id }, ...ofTheCollege(user)],
        },
      });
      if (count === 0) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      }
      return { dryRun: false as const, deleted: true as const, impact };
    }),
});
