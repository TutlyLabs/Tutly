import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { Role } from "@tutly/db/browser";
import { createLogger } from "@tutly/logger";

import {
  organizationUserFilter,
  requireCourseReadAccess,
} from "../lib/authorization";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const logger = createLogger("api:report");

export type ReportData = {
  username: string;
  name: string | null;
  submissionLength: number;
  assignmentLength: number;
  score: number;
  submissionEvaluatedLength: number;
  attendance: string;
  mentorUsername: string | null;
};

export const reportRouter = createTRPCRouter({
  generateReport: protectedProcedure
    .input(
      z.object({
        courseId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;

      if (currentUser.role !== "INSTRUCTOR" && currentUser.role !== "MENTOR") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You are not authorized to generate report",
        });
      }

      if (input.courseId !== "all") {
        await requireCourseReadAccess(ctx, input.courseId);
      }

      // First, get the courses the current user is enrolled in
      const enrolledCourses = await ctx.db.enrolledUsers.findMany({
        where: {
          username: currentUser.username,
          courseId: {
            not: null,
          },
        },
        select: {
          courseId: true,
        },
      });

      const courseIds = enrolledCourses
        .map((enrolled) => enrolled.courseId)
        .filter((id): id is string => id !== null);

      // Base where clause for enrolled users
      const whereClause = {
        user: {
          role: Role.STUDENT,
          ...organizationUserFilter(currentUser),
        },
        courseId: input.courseId === "all" ? { in: courseIds } : input.courseId,
        ...(currentUser.role === "MENTOR"
          ? { mentorUsername: currentUser.username }
          : {}),
      };

      const enrolledUsers = await ctx.db.enrolledUsers.findMany({
        where: whereClause,
        include: {
          user: true,
        },
      });

      // Base where clause for submissions
      const submissionsWhereClause = {
        enrolledUser: {
          user: {
            role: Role.STUDENT,
            ...organizationUserFilter(currentUser),
          },
          courseId:
            input.courseId === "all" ? { in: courseIds } : input.courseId,
          ...(currentUser.role === "MENTOR"
            ? { mentorUsername: currentUser.username }
            : {}),
        },
      };

      const submissions = await ctx.db.submission.findMany({
        where: { ...submissionsWhereClause, status: "SUBMITTED" },
        include: {
          enrolledUser: {
            include: {
              user: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      });

      // Base where clause for attendance
      const attendanceWhereClause = {
        attended: true,
        class: {
          courseId:
            input.courseId === "all" ? { in: courseIds } : input.courseId,
        },
        ...(currentUser.role === "MENTOR"
          ? { username: { in: enrolledUsers.map((eu) => eu.username) } }
          : {}),
      };

      const attendance = await ctx.db.attendance.findMany({
        where: attendanceWhereClause,
        include: {
          class: true,
        },
      });

      const groupedAttendance = attendance.reduce(
        (acc: Record<string, number>, curr) => {
          const username = curr.username;
          acc[username] = (acc[username] || 0) + 1;
          return acc;
        },
        {},
      );

      const totalClasses = await ctx.db.class.count({
        where: {
          courseId:
            input.courseId === "all" ? { in: courseIds } : input.courseId,
        },
      });

      const obj: Record<
        string,
        {
          username: string;
          name: string | null;
          submissions: Set<string>;
          submissionsLength: number;
          assignments: Set<string>;
          assignmentLength: number;
          mentorUsername: string | null;
          score?: number;
          submissionEvaluatedLength?: number;
          attendance?: number;
        }
      > = {};
      enrolledUsers.forEach((enrolledUser) => {
        obj[enrolledUser.username] = {
          username: enrolledUser.username,
          name: enrolledUser.user.name,
          submissions: new Set(),
          submissionsLength: 0,
          assignments: new Set(),
          assignmentLength: 0,
          mentorUsername: enrolledUser.mentorUsername,
        };
      });

      submissions.forEach((submission) => {
        const username = submission.enrolledUser.username;
        const userObj = obj[username] as {
          submissions: Set<string>;
          submissionsLength: number;
          assignments: Set<string>;
          assignmentLength: number;
          mentorUsername: string | null;
        };
        userObj.submissions.add(submission.id);
        userObj.submissionsLength++;
        if (submission.attachmentId) {
          userObj.assignments.add(submission.attachmentId);
        }
        userObj.assignmentLength = userObj.assignments.size;
        userObj.mentorUsername = submission.enrolledUser.mentorUsername;
      });

      const points = await ctx.db.point.findMany({
        where: {
          submissions: {
            status: "SUBMITTED",
            enrolledUser: {
              courseId:
                input.courseId === "all" ? { in: courseIds } : input.courseId,
              ...(currentUser.role === "MENTOR"
                ? { mentorUsername: currentUser.username }
                : {}),
            },
          },
        },
        include: {
          submissions: {
            where: {
              status: "SUBMITTED",
            },
            include: {
              enrolledUser: true,
            },
          },
        },
      });

      Object.values(obj).forEach((ob) => {
        try {
          const userPoints = points.filter(
            (point) => point.submissions?.enrolledUser.username === ob.username,
          );

          ob.score = userPoints.reduce((acc, curr) => acc + curr.score, 0);
          ob.submissionEvaluatedLength = new Set(
            userPoints.map((point) => point.submissions?.id).filter(Boolean),
          ).size;
        } catch (e) {
          logger.error(
            { err: e, courseId: input.courseId },
            "failed to aggregate report scores",
          );
        }
      });

      Object.values(obj).forEach((ob) => {
        if (input.courseId === "all") {
          const userAttendance = attendance.filter(
            (a) => a.username === ob.username,
          ).length;
          const totalClassesForUser = totalClasses;
          ob.attendance =
            totalClassesForUser === 0
              ? 0
              : (userAttendance * 100) / totalClassesForUser;
        } else {
          ob.attendance =
            ((groupedAttendance[ob.username] ?? 0) * 100) / totalClasses;
        }
      });

      const SelectedFields: Array<ReportData> = Object.values(obj).map(
        (ob) => ({
          username: ob.username,
          name: ob.name,
          submissionLength: ob.submissionsLength,
          assignmentLength: ob.assignmentLength,
          score: ob.score ?? 0,
          submissionEvaluatedLength: ob.submissionEvaluatedLength ?? 0,
          attendance:
            typeof ob.attendance === "number"
              ? ob.attendance.toFixed(2)
              : "0.00",
          mentorUsername: ob.mentorUsername ?? "",
        }),
      );

      SelectedFields.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
      SelectedFields.sort((a, b) => b.score - a.score);
      SelectedFields.sort((a, b) =>
        (a.mentorUsername ?? "").localeCompare(b.mentorUsername ?? ""),
      );

      return SelectedFields;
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
        include: {
          course: true,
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
