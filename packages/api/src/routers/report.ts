import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { TRPCContext } from "../trpc";
import { requireCourseReadAccess, requireUser } from "../lib/authorization";
import {
  generateReport,
  getReportPage,
  REPORT_SORT_COLUMNS,
} from "../lib/report";
import { courseIdSchema, paginationSchema } from "../schemas/common";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export type { ReportData } from "../lib/report";

async function requireReportAccess(ctx: TRPCContext, courseId: string) {
  const currentUser = requireUser(ctx);
  if (currentUser.role !== "INSTRUCTOR" && currentUser.role !== "MENTOR") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You are not authorized to generate report",
    });
  }
  if (courseId !== "all") await requireCourseReadAccess(ctx, courseId);
  return currentUser;
}

const sortColumns = Object.keys(REPORT_SORT_COLUMNS) as [
  keyof typeof REPORT_SORT_COLUMNS,
  ...Array<keyof typeof REPORT_SORT_COLUMNS>,
];

export const reportRouter = createTRPCRouter({
  /** Every row at once, for exports and installed apps. */
  generateReport: protectedProcedure
    .input(
      z.object({
        courseId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const viewer = await requireReportAccess(ctx, input.courseId);
      return generateReport(ctx.db, viewer, input.courseId);
    }),

  listReport: protectedProcedure
    .input(
      paginationSchema.extend({
        courseId: courseIdSchema,
        /** An empty string selects students without a mentor. */
        mentorUsername: z.string().optional(),
        sort: z.enum(sortColumns).default("username"),
        direction: z.enum(["asc", "desc"]).default("asc"),
      }),
    )
    .query(async ({ ctx, input }) => {
      const viewer = await requireReportAccess(ctx, input.courseId);
      return getReportPage(ctx.db, viewer, input);
    }),

  getReportPageData: protectedProcedure
    .input(
      z.object({
        courseId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      const { courseId } = input;

      if (!courseId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid course ID",
        });
      }

      // Check if user has appropriate role
      if (currentUser.role !== "INSTRUCTOR" && currentUser.role !== "MENTOR") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Unauthorized access",
        });
      }

      // Fetch enrolled courses for the user
      const enrolledCourses = await ctx.db.enrolledUsers.findMany({
        where: {
          username: currentUser.username,
          courseId: {
            not: null,
          },
        },
        select: {
          course: { select: { id: true, title: true, isPublished: true } },
        },
      });

      const courses = enrolledCourses.map((enrolled) => enrolled.course);
      const isMentor = currentUser.role === "MENTOR";

      return {
        courseId,
        courses,
        isMentor,
        user: currentUser,
      };
    }),
});
