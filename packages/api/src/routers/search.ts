import { z } from "zod";

import { runsCourses, worksWithStudents } from "@tutly/auth/roles";
import { createLogger } from "@tutly/logger";

import { find, toFindAgain } from "../lib/search";
import { ofTheCollege } from "../lib/seen-courses";
import { findInput, foundSchema } from "../schemas/search";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const logger = createLogger("api:search");

export const searchRouter = createTRPCRouter({
  find: protectedProcedure
    .input(findInput)
    .output(foundSchema)
    .query(({ ctx, input }) => find(ctx.db, ctx.session.user, input.query)),

  toFindAgain: protectedProcedure
    .output(foundSchema.pick({ classes: true, assignments: true }))
    .query(({ ctx }) => toFindAgain(ctx.db, ctx.session.user)),

  globalSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().min(1),
        categories: z
          .array(
            z.enum([
              "all",
              "courses",
              "classes",
              "assignments",
              "doubts",
              "users",
              "schedule",
              "notifications",
            ]),
          )
          .optional()
          .default(["all"]),
        limit: z.number().min(1).max(50).optional().default(10),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      const { query, categories, limit } = input;

      const results = {
        courses: [] as any[],
        classes: [] as any[],
        assignments: [] as any[],
        doubts: [] as any[],
        users: [] as any[],
        schedule: [] as any[],
        notifications: [] as any[],
      };

      try {
        // Get user's accessible course IDs once (optimization)
        const getUserCourseIds = async () => {
          return await ctx.db.course.findMany({
            where: runsCourses(currentUser.role)
              ? {
                  OR: [
                    { createdById: currentUser.id },
                    ...ofTheCollege(currentUser),
                    {
                      enrolledUsers: {
                        some: { username: currentUser.username },
                      },
                    },
                  ],
                }
              : currentUser.role === "MENTOR"
                ? {
                    enrolledUsers: {
                      some: { mentorUsername: currentUser.username },
                    },
                  }
                : {
                    enrolledUsers: {
                      some: { username: currentUser.username },
                    },
                  },
            select: { id: true },
          });
        };

        let userCourseIds: { id: string }[] | null = null;
        const needsCourseIds = categories.some((cat) =>
          [
            "all",
            "classes",
            "assignments",
            "doubts",
            "users",
            "schedule",
          ].includes(cat),
        );

        if (needsCourseIds) {
          userCourseIds = await getUserCourseIds();
        }

        const courseIds = userCourseIds?.map((c) => c.id) || [];

        const searches = [
          async () => {
            // Search Courses
            if (categories.includes("all") || categories.includes("courses")) {
              const coursesQuery: any = {
                where: {
                  title: {
                    contains: query,
                    mode: "insensitive" as const,
                  },
                },
                take: limit,
                select: {
                  id: true,
                  title: true,
                  image: true,
                  createdBy: {
                    select: {
                      name: true,
                      username: true,
                    },
                  },
                  _count: {
                    select: {
                      classes: true,
                      enrolledUsers: true,
                    },
                  },
                },
                orderBy: {
                  updatedAt: "desc" as const,
                },
              };

              // Filter by role
              if (runsCourses(currentUser.role)) {
                coursesQuery.where = {
                  ...coursesQuery.where,
                  OR: [
                    { createdById: currentUser.id },
                    ...ofTheCollege(currentUser),
                    {
                      enrolledUsers: {
                        some: {
                          username: currentUser.username,
                        },
                      },
                    },
                  ],
                };
              } else if (currentUser.role === "MENTOR") {
                coursesQuery.where = {
                  ...coursesQuery.where,
                  enrolledUsers: {
                    some: {
                      mentorUsername: currentUser.username,
                    },
                  },
                };
              } else {
                coursesQuery.where = {
                  ...coursesQuery.where,
                  enrolledUsers: {
                    some: {
                      username: currentUser.username,
                    },
                  },
                };
              }

              results.courses = await ctx.db.course.findMany(coursesQuery);
            }
          },
          async () => {
            // Search Classes
            if (categories.includes("all") || categories.includes("classes")) {
              if (courseIds.length > 0) {
                results.classes = await ctx.db.class.findMany({
                  where: {
                    title: {
                      contains: query,
                      mode: "insensitive",
                    },
                    courseId: {
                      in: courseIds,
                    },
                  },
                  take: limit,
                  select: {
                    id: true,
                    title: true,
                    courseId: true,
                    course: {
                      select: {
                        title: true,
                      },
                    },
                    video: {
                      select: {
                        videoType: true,
                      },
                    },
                    createdAt: true,
                  },
                  orderBy: {
                    createdAt: "desc",
                  },
                });
              }
            }
          },
          async () => {
            // Search Assignments
            if (
              categories.includes("all") ||
              categories.includes("assignments")
            ) {
              if (courseIds.length > 0) {
                results.assignments = await ctx.db.attachment.findMany({
                  where: {
                    title: {
                      contains: query,
                      mode: "insensitive",
                    },
                    attachmentType: "ASSIGNMENT",
                    OR: [
                      { courseId: { in: courseIds } },
                      {
                        courseId: null,
                        class: { courseId: { in: courseIds } },
                      },
                    ],
                  },
                  take: limit,
                  select: {
                    id: true,
                    title: true,
                    courseId: true,
                    course: {
                      select: {
                        title: true,
                      },
                    },
                    dueDate: true,
                    submissionMode: true,
                    _count: {
                      select: {
                        submissions: {
                          where: {
                            status: "SUBMITTED",
                          },
                        },
                      },
                    },
                  },
                  orderBy: {
                    createdAt: "desc",
                  },
                });
              }
            }
          },
          async () => {
            // Search Doubts
            if (categories.includes("all") || categories.includes("doubts")) {
              if (courseIds.length > 0) {
                results.doubts = await ctx.db.doubt.findMany({
                  where: {
                    OR: [
                      {
                        title: {
                          contains: query,
                          mode: "insensitive",
                        },
                      },
                      {
                        description: {
                          contains: query,
                          mode: "insensitive",
                        },
                      },
                    ],
                    courseId: {
                      in: courseIds,
                    },
                  },
                  take: limit,
                  select: {
                    id: true,
                    title: true,
                    description: true,
                    courseId: true,
                    user: {
                      select: {
                        name: true,
                        username: true,
                        image: true,
                      },
                    },
                    course: {
                      select: {
                        title: true,
                      },
                    },
                    _count: {
                      select: {
                        response: true,
                      },
                    },
                    createdAt: true,
                  },
                  orderBy: {
                    createdAt: "desc",
                  },
                });
              }
            }
          },
          async () => {
            // Search Users (only for instructors and mentors)
            if (
              (categories.includes("all") || categories.includes("users")) &&
              worksWithStudents(currentUser.role)
            ) {
              if (courseIds.length > 0) {
                results.users = await ctx.db.user.findMany({
                  where: {
                    AND: [
                      currentUser.role === "MENTOR"
                        ? { role: "STUDENT" } // Mentors can only see students
                        : { role: { in: ["STUDENT", "MENTOR"] } }, // Instructors can see students and mentors
                      {
                        enrolledUsers: {
                          some: {
                            courseId: {
                              in: courseIds,
                            },
                          },
                        },
                      },
                      {
                        OR: [
                          {
                            name: {
                              contains: query,
                              mode: "insensitive",
                            },
                          },
                          {
                            username: {
                              contains: query,
                              mode: "insensitive",
                            },
                          },
                          {
                            email: {
                              contains: query,
                              mode: "insensitive",
                            },
                          },
                        ],
                      },
                    ],
                  },
                  take: limit,
                  select: {
                    id: true,
                    name: true,
                    username: true,
                    email: true,
                    image: true,
                    role: true,
                  },
                  orderBy: {
                    name: "asc",
                  },
                });
              }
            }
          },
          async () => {
            // Search Schedule Events
            if (categories.includes("all") || categories.includes("schedule")) {
              if (courseIds.length > 0) {
                results.schedule = await ctx.db.scheduleEvent.findMany({
                  where: {
                    title: {
                      contains: query,
                      mode: "insensitive",
                    },
                    courseId: {
                      in: courseIds,
                    },
                  },
                  take: limit,
                  select: {
                    id: true,
                    title: true,
                    startTime: true,
                    endTime: true,
                    courseId: true,
                    course: {
                      select: {
                        title: true,
                      },
                    },
                    isPublished: true,
                  },
                  orderBy: {
                    startTime: "desc",
                  },
                });
              }
            }
          },
          async () => {
            // Search Notifications
            if (
              categories.includes("all") ||
              categories.includes("notifications")
            ) {
              results.notifications = await ctx.db.notification.findMany({
                where: {
                  intendedForId: currentUser.id,
                  message: {
                    contains: query,
                    mode: "insensitive",
                  },
                },
                take: limit,
                select: {
                  id: true,
                  message: true,
                  eventType: true,
                  readAt: true,
                  customLink: true,
                  causedBy: {
                    select: {
                      name: true,
                      username: true,
                      image: true,
                    },
                  },
                  createdAt: true,
                },
                orderBy: {
                  createdAt: "desc",
                },
              });
            }
          },
        ];
        // One failing category must not empty the others.
        const outcomes = await Promise.allSettled(
          searches.map((search) => search()),
        );
        for (const outcome of outcomes) {
          if (outcome.status === "rejected") {
            logger.error(
              { err: outcome.reason as unknown, userId: currentUser.id },
              "global search failed for one category",
            );
          }
        }

        return results;
      } catch (error) {
        // Degrade to whatever categories resolved before the failure.
        logger.error(
          { err: error, userId: ctx.session.user.id },
          "global search failed",
        );
        return results;
      }
    }),

  getRecentItems: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    // Get user's courses
    const userCourses = await ctx.db.course.findMany({
      where: runsCourses(currentUser.role)
        ? {
            OR: [
              { createdById: currentUser.id },
              ...ofTheCollege(currentUser),
              {
                enrolledUsers: {
                  some: { username: currentUser.username },
                },
              },
            ],
          }
        : currentUser.role === "MENTOR"
          ? {
              enrolledUsers: {
                some: { mentorUsername: currentUser.username },
              },
            }
          : {
              enrolledUsers: {
                some: { username: currentUser.username },
              },
            },
      take: 5,
      select: {
        id: true,
        title: true,
        image: true,
        updatedAt: true,
        _count: {
          select: {
            classes: true,
            enrolledUsers: runsCourses(currentUser.role),
          },
        },
        ...(currentUser.role === "MENTOR" && {
          enrolledUsers: {
            where: {
              mentorUsername: currentUser.username,
            },
            select: {
              id: true,
            },
          },
        }),
      },
      orderBy: {
        updatedAt: "desc",
      },
    });

    const coursesWithCounts = userCourses.map((course: any) => ({
      ...course,
      _count: {
        classes: course._count.classes,
        enrolledUsers: course._count.enrolledUsers,
        mentees:
          currentUser.role === "MENTOR"
            ? course.enrolledUsers?.length || 0
            : undefined,
      },
      enrolledUsers: undefined,
    }));

    const courseIds = userCourses.map((c) => c.id);

    // Get recent classes
    const recentClasses = courseIds.length
      ? await ctx.db.class.findMany({
          where: {
            courseId: {
              in: courseIds,
            },
          },
          take: 5,
          select: {
            id: true,
            title: true,
            courseId: true,
            course: {
              select: {
                title: true,
              },
            },
            updatedAt: true,
          },
          orderBy: {
            updatedAt: "desc",
          },
        })
      : [];

    // Get recent assignments
    const recentAssignments = courseIds.length
      ? await ctx.db.attachment.findMany({
          where: {
            courseId: {
              in: courseIds,
            },
            attachmentType: "ASSIGNMENT",
          },
          take: 5,
          select: {
            id: true,
            title: true,
            courseId: true,
            dueDate: true,
            course: {
              select: {
                title: true,
              },
            },
            updatedAt: true,
          },
          orderBy: {
            updatedAt: "desc",
          },
        })
      : [];

    return {
      courses: coursesWithCounts,
      classes: recentClasses,
      assignments: recentAssignments,
    };
  }),
});
