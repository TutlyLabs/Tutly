import { TRPCError } from "@trpc/server";

import { Prisma } from "@tutly/db/client";

import { assignmentsOf, getWorkByCourse } from "../lib/points";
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

    const [totalsOf, assignments] = await Promise.all([
      getWorkByCourse(ctx.db, Prisma.sql`e.username = ${currentUser.username}`),
      ctx.db.attachment.findMany({
        where: assignmentsOf(enrolledCourses.map((course) => course.id)),
        select: { courseId: true, class: { select: { courseId: true } } },
      }),
    ]);

    const courses = enrolledCourses.map((course) => {
      const totals = totalsOf(course.id);
      return {
        courseId: course.id,
        courseTitle: course.title,
        assignmentsSubmitted: totals.assignments,
        totalPoints: totals.points,
        totalAssignments: assignments.filter(
          (a) => a.courseId === course.id || a.class?.courseId === course.id,
        ).length,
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
