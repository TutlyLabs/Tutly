import { Role } from "@tutly/db/browser";

import { getStudentTotals } from "../lib/points";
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
            attachments: {
              where: {
                attachmentType: "ASSIGNMENT",
              },
              select: {
                id: true,
                title: true,
                submissions: {
                  where: {
                    enrolledUser: {
                      username: currentUser.username,
                    },
                    status: "SUBMITTED",
                  },
                  select: {
                    id: true,
                    points: {
                      select: {
                        score: true,
                      },
                    },
                  },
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

    const totalsOf = await getStudentTotals(ctx.db, currentUser.username);

    return {
      courses: enrolledCourses.map((enrolledCourse) => {
        const courseAssignments = enrolledCourse.course?.attachments ?? [];
        const totals = totalsOf(enrolledCourse.course?.id);

        return {
          courseId: enrolledCourse.course?.id,
          courseTitle: enrolledCourse.course?.title,
          mentorUsername: enrolledCourse.mentorUsername,
          assignments: courseAssignments,
          assignmentsSubmitted: totals.submissions,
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

    const totals = await ctx.db.$queryRaw<
      Array<{
        courseId: string;
        menteeCount: number;
        totalSubmissions: number;
        evaluatedAssignments: number;
      }>
    >`
      select e."courseId", count(distinct e.id)::int as "menteeCount",
        count(s.id)::int as "totalSubmissions",
        (count(s.id) filter (where exists (
          select 1 from "Point" p where p."submissionId" = s.id
        )))::int as "evaluatedAssignments"
      from "EnrolledUsers" e
      left join submission s
        on s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
      where e."mentorUsername" = ${currentUser.username}
      group by e."courseId"`;
    const totalsByCourse = new Map(totals.map((row) => [row.courseId, row]));

    return {
      courses: mentorCourses.map((course) => {
        const row = totalsByCourse.get(course.id);
        return {
          courseId: course.id,
          courseTitle: course.title,
          menteeCount: row?.menteeCount ?? 0,
          evaluatedAssignments: row?.evaluatedAssignments ?? 0,
          totalSubmissions: row?.totalSubmissions ?? 0,
        };
      }),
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
