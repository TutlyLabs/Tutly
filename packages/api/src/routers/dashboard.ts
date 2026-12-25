import { Role } from "@tutly/db/browser";
import { Prisma } from "@tutly/db/client";

import {
  assignmentsOf,
  getPointsByAssignment,
  getWorkByCourse,
} from "../lib/points";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export const dashboardRouter = createTRPCRouter({
  getStudentDashboardData: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    const enrolledCourses = await ctx.db.enrolledUsers.findMany({
      where: {
        username: currentUser.username,
        user: {
          organizationId: currentUser.organizationId,
        },
      },
      select: {
        mentorUsername: true,
        course: {
          select: {
            id: true,
            title: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    const courseIds = enrolledCourses.flatMap(({ course }) => course?.id ?? []);
    const [assignments, points, totalsOf] = await Promise.all([
      ctx.db.attachment.findMany({
        where: assignmentsOf(courseIds),
        select: {
          id: true,
          title: true,
          courseId: true,
          class: { select: { courseId: true } },
          submissions: {
            where: {
              enrolledUser: { username: currentUser.username },
              status: "SUBMITTED",
            },
            select: { id: true, points: { select: { score: true } } },
          },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      getPointsByAssignment(ctx.db, currentUser.username),
      getWorkByCourse(ctx.db, Prisma.sql`e.username = ${currentUser.username}`),
    ]);

    return {
      courses: enrolledCourses.map((enrolledCourse) => {
        const courseId = enrolledCourse.course?.id;
        const courseAssignments = assignments
          .filter(
            (a) =>
              courseId &&
              (a.courseId === courseId || a.class?.courseId === courseId),
          )
          .map(({ id, title, submissions }) => ({
            id,
            title,
            submissions,
            points: points.get(id) ?? 0,
          }));
        const totals = totalsOf(courseId);

        return {
          courseId,
          courseTitle: enrolledCourse.course?.title,
          mentorUsername: enrolledCourse.mentorUsername,
          assignments: courseAssignments,
          assignmentsSubmitted: totals.assignments,
          totalPoints: totals.points,
          totalAssignments: courseAssignments.length,
        };
      }),
      currentUser,
    };
  }),

  getMentorDashboardData: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    const mentorCourses = await ctx.db.course.findMany({
      where: {
        enrolledUsers: {
          some: {
            mentorUsername: currentUser.username,
            user: {
              organizationId: currentUser.organizationId,
            },
          },
        },
      },
      select: { id: true, title: true },
      orderBy: {
        createdAt: "desc",
      },
    });

    const [mentees, workOf] = await Promise.all([
      ctx.db.enrolledUsers.groupBy({
        by: ["courseId"],
        where: { mentorUsername: currentUser.username },
        _count: true,
      }),
      getWorkByCourse(
        ctx.db,
        Prisma.sql`e."mentorUsername" = ${currentUser.username}`,
      ),
    ]);
    const menteesByCourse = new Map(
      mentees.map((row) => [row.courseId, row._count]),
    );

    return {
      courses: mentorCourses.map((course) => ({
        courseId: course.id,
        courseTitle: course.title,
        menteeCount: menteesByCourse.get(course.id) ?? 0,
        evaluatedAssignments: workOf(course.id).evaluatedAssignments,
        totalSubmissions: workOf(course.id).submissions,
      })),
    };
  }),

  getInstructorDashboardData: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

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

    const courses = await ctx.db.course.findMany({
      where: {
        id: {
          in: courseIds,
        },
      },
      select: {
        id: true,
        title: true,
        _count: {
          select: {
            classes: true,
            enrolledUsers: {
              where: {
                user: {
                  role: "STUDENT",
                },
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return {
      courses: courses.map((course) => ({
        courseId: course.id,
        courseTitle: course.title,
        classCount: course._count.classes,
        studentCount: course._count.enrolledUsers,
      })),
      totalCourses: courses.length,
    };
  }),

  getCourseSelectorData: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;
    const role: Role = currentUser.role;

    let courses: Array<{ courseId: string; courseTitle: string }> = [];

    if (role === Role.STUDENT) {
      const enrolledCourses = await ctx.db.enrolledUsers.findMany({
        where: {
          username: currentUser.username,
          user: {
            organizationId: currentUser.organizationId,
          },
        },
        select: {
          course: {
            select: {
              id: true,
              title: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      courses = enrolledCourses.map((enrolledCourse) => ({
        courseId: enrolledCourse.course?.id ?? "",
        courseTitle: enrolledCourse.course?.title ?? "",
      }));
    } else if (role === Role.MENTOR) {
      const mentorCourses = await ctx.db.course.findMany({
        where: {
          enrolledUsers: {
            some: {
              mentorUsername: currentUser.username,
              user: {
                organizationId: currentUser.organizationId,
              },
            },
          },
        },
        select: {
          id: true,
          title: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      courses = mentorCourses.map((course) => ({
        courseId: course.id,
        courseTitle: course.title,
      }));
    } else if (role === Role.INSTRUCTOR) {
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

      const instructorCourses = await ctx.db.course.findMany({
        where: {
          id: {
            in: courseIds,
          },
        },
        select: {
          id: true,
          title: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      courses = instructorCourses.map((course) => ({
        courseId: course.id,
        courseTitle: course.title,
      }));
    }

    return { courses };
  }),
});
