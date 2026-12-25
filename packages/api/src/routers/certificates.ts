import { TRPCError } from "@trpc/server";

import { getStudentTotals } from "../lib/points";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export const certificatesRouter = createTRPCRouter({
  getStudentCertificateData: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    if (currentUser.role !== "STUDENT") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only students can access certificates",
      });
    }

    const enrolments = await ctx.db.enrolledUsers.findMany({
      where: {
        username: currentUser.username,
        courseId: { not: null },
        user: {
          organizationId: currentUser.organizationId,
        },
      },
      select: { course: { select: { id: true, title: true } } },
      orderBy: {
        createdAt: "desc",
      },
    });
    const enrolledCourses = enrolments.flatMap(({ course }) => course ?? []);

    const [totalsOf, assignmentCounts] = await Promise.all([
      getStudentTotals(ctx.db, currentUser.username),
      ctx.db.attachment.groupBy({
        by: ["courseId"],
        where: {
          courseId: { in: enrolledCourses.map((course) => course.id) },
          attachmentType: "ASSIGNMENT",
        },
        _count: true,
      }),
    ]);
    const assignmentsByCourse = new Map(
      assignmentCounts.map((row) => [row.courseId, row._count]),
    );

    const courses = enrolledCourses.map((course) => {
      const totals = totalsOf(course.id);
      return {
        courseId: course.id,
        courseTitle: course.title,
        assignmentsSubmitted: totals.submissions,
        totalPoints: totals.points,
        totalAssignments: assignmentsByCourse.get(course.id) ?? 0,
      };
    });

    return {
      courses,
      currentUser: {
        name: currentUser.name,
        username: currentUser.username,
        organizationName: currentUser.organization?.name ?? null,
      },
    };
  }),
});
