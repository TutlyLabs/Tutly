import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { Prisma } from "@tutly/db/client";
import { db } from "@tutly/db";
import { readSandpackTemplate, readSubmission } from "@tutly/storage";

import type { SandpackTemplate } from "../lib/template-policy";
import type { TRPCContext } from "../trpc";
import {
  boardFilters,
  getAssignmentBoard,
  getMissingStudents,
  getStudentProgress,
  getSubmissionsToReview,
  progressFilters,
  progressSorts,
  reviewSorts,
} from "../lib/assignment-lists";
import {
  canManageAssignment,
  requireAssignmentManageAccess,
  requireAssignmentReadAccess,
  requireCourseReadAccess,
  requireUser,
  resolveTargetUsername,
} from "../lib/authorization";
import { locatorFrom, locatorSelect } from "../lib/storage-locator";
import {
  SELF_REPORTED_TEST_TRIGGER,
  templateColumns,
  withoutTemplateFiles,
} from "../lib/submission-rules";
import {
  filterTemplateForStudent,
  mergeForAudience,
} from "../lib/template-policy";
import {
  buildWorkspaceObjectKey,
  getArtifactUploadUrl,
  workspaceArtifactBucket,
} from "../lib/workspace-artifacts";
import { defaultWorkspaceConfig } from "../lib/workspace-config";
import {
  courseIdSchema,
  idSchema,
  paginationSchema,
  toPage,
  usernameSchema,
} from "../schemas/common";
import { createTRPCRouter, mentorProcedure, protectedProcedure } from "../trpc";

async function loadSandboxTemplate(
  assignmentId: string,
  { full }: { full: boolean },
): Promise<string | null> {
  const row = await db.attachment.findUnique({
    where: { id: assignmentId },
    select: locatorSelect,
  });
  if (!row) return null;
  const parsed = await readSandpackTemplate(locatorFrom(row));
  if (!parsed) return null;
  const template = full
    ? parsed
    : filterTemplateForStudent(parsed as SandpackTemplate);
  return Buffer.from(JSON.stringify(template), "utf-8").toString("base64");
}

export type AssignmentDetails = {
  sortedAssignments: Array<{
    id: string;
    enrolledUser: {
      username: string;
    };
  }>;
  notSubmittedMentees: Array<{
    username: string;
  }>;
  isCourseAdmin: boolean;
};

const searchSchema = z.string().trim().max(100).optional();

/** Instructors see every course they are enrolled in, others published ones. */
function findBoardCourses(ctx: TRPCContext) {
  const { username, role } = requireUser(ctx);
  return ctx.db.course.findMany({
    where: {
      enrolledUsers: { some: { username } },
      ...(role !== "INSTRUCTOR" && { isPublished: true }),
    },
    select: { id: true, title: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

function findCoursesOf(ctx: TRPCContext, username: string) {
  return ctx.db.course.findMany({
    where: { enrolledUsers: { some: { username } } },
    select: { id: true, title: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

/** Other staff roles have never seen submissions on the review screens. */
const isReviewer = (role: string) => role === "INSTRUCTOR" || role === "MENTOR";

const workspaceTestCaseInput = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  visibility: z.enum(["VISIBLE", "HIDDEN"]).default("VISIBLE"),
  command: z.string().min(1),
  points: z.number().int().min(0).default(1),
  timeoutMs: z.number().int().min(1000).default(120000),
  metadata: z.any().optional(),
  artifactId: z.string().nullable().optional(),
});

const workspaceArtifactUploadInput = z.object({
  kind: z.enum(["STARTER", "MIGRATION"]).default("STARTER"),
  fileName: z.string().default("starter.zip"),
  mimeType: z.string().default("application/zip"),
  sizeBytes: z.number().int().min(0).optional(),
  checksum: z.string().optional(),
  manifest: z.any().optional(),
});

export const assignmentsRouter = createTRPCRouter({
  getAssignmentDetailsForSubmission: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const access = await requireAssignmentReadAccess(ctx, input.id);
      const currentUser = ctx.session.user;

      const assignment = await ctx.db.attachment.findUnique({
        where: {
          id: input.id,
        },
        include: {
          class: {
            include: {
              course: true,
            },
          },
          submissions: {
            where: {
              enrolledUser: {
                user: {
                  id: currentUser.id,
                },
              },
              status: "SUBMITTED",
            },
            include: {
              enrolledUser: {
                include: {
                  submission: true,
                },
              },
              points: true,
            },
          },
        },
      });

      if (!assignment) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Assignment not found",
        });
      }

      // An assignment can belong to a course without belonging to a class.
      const courseId = assignment.courseId ?? assignment.class?.courseId;
      if (!courseId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      }

      const mentorDetails = await ctx.db.enrolledUsers.findFirst({
        where: {
          username: currentUser.username,
          courseId,
        },
        select: {
          mentor: {
            select: {
              username: true,
            },
          },
        },
      });

      return {
        assignment: {
          id: assignment.id,
          title: assignment.title,
          link: assignment.link,
          details: assignment.details,
          detailsJson: assignment.detailsJson,
          sandboxTemplate: await loadSandboxTemplate(assignment.id, {
            full: canManageAssignment(currentUser, access),
          }),
          class: assignment.class && {
            id: assignment.class.id,
            title: assignment.class.title,
            courseId: assignment.class.courseId,
            course: {
              id: assignment.class.course?.id,
              title: assignment.class.course?.title,
            },
          },
          submissions: assignment.submissions.map((submission) => {
            return { id: submission.id };
          }),
          maxSubmissions: assignment.maxSubmissions,
          dueDate: assignment.dueDate,
        },
        mentorDetails,
      };
    }),

  getBoardCourses: protectedProcedure.query(({ ctx }) => findBoardCourses(ctx)),

  /** The viewer's assignments, or with `username` those of one student. */
  listAssignments: protectedProcedure
    .input(
      paginationSchema.extend({
        courseId: courseIdSchema.optional(),
        username: usernameSchema.optional(),
        filter: z.enum(boardFilters).default("all"),
      }),
    )
    .query(async ({ ctx, input: { courseId, username, ...input } }) => {
      const student = username && (await resolveTargetUsername(ctx, username));
      const courses =
        student && student !== ctx.session.user.username
          ? await findCoursesOf(ctx, student)
          : await findBoardCourses(ctx);
      const courseIds = courses
        .map(({ id }) => id)
        .filter((id) => !courseId || id === courseId);
      return getAssignmentBoard(ctx.db, ctx.session.user, {
        ...input,
        courseIds,
        student,
      });
    }),

  getStudentOverview: mentorProcedure
    .input(z.object({ username: usernameSchema }))
    .query(async ({ ctx, input }) => {
      const username = await resolveTargetUsername(ctx, input.username);
      const [student, courses] = await Promise.all([
        ctx.db.user.findUnique({
          where: { username },
          select: { username: true, name: true, image: true, email: true },
        }),
        findCoursesOf(ctx, username),
      ]);
      if (!student) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Student not found",
        });
      }
      return { student, courses };
    }),

  getProgressCourses: mentorProcedure.query(({ ctx }) => {
    const { username, role } = ctx.session.user;
    return ctx.db.course.findMany({
      where: {
        enrolledUsers: {
          some: role === "MENTOR" ? { mentorUsername: username } : { username },
        },
      },
      select: { id: true, title: true, isPublished: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  }),

  listStudentProgress: mentorProcedure
    .input(
      paginationSchema.extend({
        courseId: courseIdSchema,
        search: searchSchema,
        filter: z.enum(progressFilters).default("all"),
        sort: z.enum(progressSorts).default("submitted"),
        direction: z.enum(["asc", "desc"]).default("desc"),
      }),
    )
    .query(async ({ ctx, input }) => {
      await requireCourseReadAccess(ctx, input.courseId);
      return getStudentProgress(ctx.db, ctx.session.user, input);
    }),

  listMissingStudents: mentorProcedure
    .input(
      paginationSchema.extend({
        assignmentId: idSchema,
        mentorUsername: usernameSchema.optional(),
        search: searchSchema,
      }),
    )
    .query(async ({ ctx, input }) => {
      const assignment = await requireAssignmentReadAccess(
        ctx,
        input.assignmentId,
      );
      const courseId = assignment.course?.id ?? assignment.class?.course?.id;
      if (!courseId || !isReviewer(ctx.session.user.role)) {
        return toPage([], 0, input);
      }
      return getMissingStudents(ctx.db, ctx.session.user, {
        ...input,
        courseId,
      });
    }),

  /** Without `page`, returns the page that holds `submissionId`. */
  listSubmissionsToReview: mentorProcedure
    .input(
      z.object({
        assignmentId: idSchema,
        submissionId: idSchema.optional(),
        username: usernameSchema.optional(),
        sort: z.enum(reviewSorts).default("username"),
        page: paginationSchema.shape.page.unwrap().optional(),
        limit: paginationSchema.shape.limit,
      }),
    )
    .query(async ({ ctx, input }) => {
      await requireAssignmentReadAccess(ctx, input.assignmentId);
      if (!isReviewer(ctx.session.user.role)) {
        return {
          ...toPage([], 0, { page: 1, limit: input.limit }),
          unevaluated: 0,
        };
      }
      return getSubmissionsToReview(ctx.db, ctx.session.user, input);
    }),

  /** Kept for installed apps; new clients use `listAssignments`. */
  getAssignmentsPageData: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    const coursesData = await ctx.db.course.findMany({
      where: {
        enrolledUsers: {
          some: {
            username: currentUser.username,
          },
        },
      },
      include: {
        classes: true,
        createdBy: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
            email: true,
            role: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        _count: {
          select: {
            classes: true,
          },
        },
        courseAdmins: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
            email: true,
            role: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    // Sort classes by creation date
    coursesData.forEach((course) => {
      course.classes.sort((a, b) => {
        return Number(a.createdAt) - Number(b.createdAt);
      });
    });

    const publishedCourses = coursesData.filter((course) => course.isPublished);
    const courses =
      currentUser.role === "INSTRUCTOR" ? coursesData : publishedCourses;

    const isInstructorScope = currentUser.role !== "STUDENT";

    // Mentors only see their mentees' submissions, matching the detail page.
    const submissionWhere =
      currentUser.role === "STUDENT"
        ? {
            status: "SUBMITTED" as const,
            enrolledUser: { username: currentUser.username },
          }
        : currentUser.role === "MENTOR"
          ? {
              status: "SUBMITTED" as const,
              enrolledUser: { mentorUsername: currentUser.username },
            }
          : { status: "SUBMITTED" as const };
    const submissionSelect = isInstructorScope
      ? {
          id: true,
          points: { select: { id: true } },
          review: { select: { status: true } },
        }
      : {
          id: true,
          submissionLink: true,
          submissionDate: true,
          overallFeedback: true,
          points: {
            select: { id: true, score: true, maxScore: true, category: true },
          },
          review: { select: { status: true } },
        };

    const assignments = await ctx.db.course.findMany({
      where: {
        enrolledUsers: {
          some: {
            username: currentUser.username,
          },
        },
      },
      select: {
        id: true,
        classes: {
          select: {
            attachments: {
              where: {
                attachmentType: "ASSIGNMENT",
              },
              omit: templateColumns,
              include: {
                class: true,
                submissions: {
                  where: submissionWhere,
                  select: submissionSelect,
                },
              },
            },
          },
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

    // Course-scoped assignments without a class link (orphans).
    const courseIds = courses.map((c) => c.id);
    const orphanAttachments =
      courseIds.length > 0
        ? await ctx.db.attachment.findMany({
            where: {
              attachmentType: "ASSIGNMENT",
              classId: null,
              courseId: { in: courseIds },
            },
            omit: templateColumns,
            include: {
              class: true,
              submissions: {
                where: submissionWhere,
                select: submissionSelect,
              },
            },
          })
        : [];

    // Inject orphans into their course as a synthetic class entry so the
    // existing UI shape stays compatible.
    const orphansByCourse = new Map<string, typeof orphanAttachments>();
    orphanAttachments.forEach((a) => {
      if (!a.courseId) return;
      const list = orphansByCourse.get(a.courseId) ?? [];
      list.push(a);
      orphansByCourse.set(a.courseId, list);
    });

    const assignmentsWithOrphans = assignments.map((course) => {
      const orphans = orphansByCourse.get(course.id) ?? [];
      if (orphans.length === 0) return course;
      return {
        ...course,
        classes: [...course.classes, { attachments: orphans }],
      };
    });

    return {
      courses,
      assignments: assignmentsWithOrphans,
    };
  }),

  getAssignmentDetailData: protectedProcedure
    .input(
      z.object({
        assignmentId: z.string(),
        username: z.string().optional(),
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(10),
        selectedMentor: z.string().optional(),
        searchQuery: z.string().default(""),
        /** Leaves out the students who have not submitted. */
        compact: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      const access = await requireAssignmentReadAccess(ctx, input.assignmentId);
      const currentUser = ctx.session.user;
      const {
        assignmentId,
        username,
        page,
        limit,
        selectedMentor,
        searchQuery,
      } = input;

      const isInstructor = currentUser.role === "INSTRUCTOR";
      const isPaged = isReviewer(currentUser.role);
      const mentorUsername = isInstructor
        ? selectedMentor && selectedMentor !== "all"
          ? selectedMentor
          : undefined
        : currentUser.username;

      const submissionWhere = {
        status: "SUBMITTED",
        enrolledUser: isPaged
          ? {
              ...(mentorUsername && { mentorUsername }),
              AND: [
                username ? { username } : {},
                searchQuery
                  ? { username: { contains: searchQuery, mode: "insensitive" } }
                  : {},
              ],
            }
          : { username: currentUser.username },
      } satisfies Prisma.submissionWhereInput;

      const courseId = access.course?.id ?? access.class?.course?.id;
      const [assignmentData, totalCount, mentorGroups, missing] =
        await Promise.all([
          ctx.db.attachment.findUnique({
            where: { id: assignmentId },
            include: {
              class: {
                select: {
                  id: true,
                  course: {
                    select: { id: true, title: true, createdById: true },
                  },
                },
              },
              course: {
                select: {
                  id: true,
                  title: true,
                  createdById: true,
                  classes: isInstructor && {
                    select: { id: true, title: true },
                    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                  },
                },
              },
              submissions: {
                where: submissionWhere,
                omit: { data: true },
                ...(isPaged && { take: limit, skip: (page - 1) * limit }),
                orderBy: [{ submissionDate: "desc" }, { id: "desc" }],
                include: {
                  enrolledUser: {
                    select: { username: true, mentorUsername: true },
                  },
                  points: { select: { category: true, score: true } },
                },
              },
            },
          }),
          isPaged
            ? ctx.db.submission.count({
                where: { attachmentId: assignmentId, ...submissionWhere },
              })
            : 0,
          isPaged && courseId
            ? ctx.db.enrolledUsers.groupBy({
                by: ["mentorUsername"],
                where: {
                  courseId,
                  mentorUsername: isInstructor
                    ? { not: null }
                    : currentUser.username,
                  user: { organizationId: currentUser.organizationId },
                },
                orderBy: { mentorUsername: "asc" },
              })
            : [],
          isPaged && courseId && !input.compact
            ? getMissingStudents(ctx.db, currentUser, {
                assignmentId,
                courseId,
                mentorUsername,
                page: 1,
                limit: 10_000,
              })
            : null,
        ]);

      if (!assignmentData) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Assignment not found",
        });
      }

      const sortedAssignments = [...assignmentData.submissions].sort((a, b) =>
        a.enrolledUser.username.localeCompare(b.enrolledUser.username),
      );

      const isCourseAdmin =
        currentUser.role === "INSTRUCTOR"
          ? currentUser.id === assignmentData.course?.createdById
          : currentUser.adminForCourses.some(
              (course) => course.id === assignmentData.course?.id,
            );

      const totalPages = Math.ceil(totalCount / limit);

      return {
        assignment: withoutTemplateFiles(assignmentData),
        assignments: sortedAssignments,
        notSubmittedMentees: missing?.items ?? [],
        isCourseAdmin,
        mentors: mentorGroups.flatMap((group) => group.mentorUsername ?? []),
        pagination: {
          currentPage: page,
          totalPages,
          pageSize: limit,
        },
      };
    }),

  getAssignmentEvaluateData: protectedProcedure
    .input(
      z.object({
        assignmentId: z.string(),
        submissionId: z.string().optional(),
        username: z.string().optional(),
        /** Leaves out the list; new clients use `listSubmissionsToReview`. */
        compact: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      if (ctx.session.user.role === "STUDENT") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Students cannot access evaluation page",
        });
      }
      await requireAssignmentReadAccess(ctx, input.assignmentId);
      const currentUser = ctx.session.user;
      const { assignmentId, submissionId, username } = input;

      const assignment = await ctx.db.attachment.findUnique({
        where: {
          id: assignmentId,
        },
        include: {
          class: {
            include: {
              course: true,
            },
          },
        },
      });

      const submissionWhere = {
        attachmentId: assignmentId,
        status: "SUBMITTED",
        enrolledUser: {
          ...(username && { username }),
          ...(currentUser.role === "MENTOR" && {
            mentorUsername: currentUser.username,
          }),
        },
      } satisfies Prisma.submissionWhereInput;
      const canReview = isReviewer(currentUser.role);
      const userSelect = {
        select: { id: true, name: true, username: true, image: true },
      };

      const [submission, listed] = await Promise.all([
        canReview && submissionId
          ? ctx.db.submission.findFirst({
              where: { ...submissionWhere, id: submissionId },
              include: {
                enrolledUser: { include: { user: userSelect } },
                points: true,
                assignment: true,
                artifacts: {
                  where: { isLatest: true },
                  orderBy: { createdAt: "desc" },
                },
                testRuns: {
                  where: { trigger: { not: SELF_REPORTED_TEST_TRIGGER } },
                  orderBy: { createdAt: "desc" },
                  take: 5,
                },
                review: true,
              },
            })
          : null,
        canReview && !input.compact
          ? ctx.db.submission.findMany({
              where: submissionWhere,
              select: {
                id: true,
                createdAt: true,
                enrolledUserId: true,
                enrolledUser: {
                  select: {
                    username: true,
                    mentorUsername: true,
                    user: userSelect,
                  },
                },
                points: { select: { id: true, category: true, score: true } },
                review: { select: { status: true } },
              },
              orderBy: [
                { enrolledUser: { username: "asc" } },
                { submissionDate: "asc" },
                { id: "asc" },
              ],
            })
          : [],
      ]);

      const attempts = new Map<string, Array<string>>();
      if (assignment?.maxSubmissions && assignment.maxSubmissions > 1) {
        for (const { id, enrolledUserId } of listed) {
          attempts.set(enrolledUserId, [
            ...(attempts.get(enrolledUserId) ?? []),
            id,
          ]);
        }
      }
      const submissions = listed.map((row) => {
        const ids = attempts.get(row.enrolledUserId);
        return {
          ...row,
          ...(ids && {
            submissionCount: ids.length,
            submissionIndex: ids.indexOf(row.id) + 1,
          }),
        };
      });

      let hydratedSubmission: any = submission;
      // Stored as a JSON string, but the evaluate payload serves the merged
      // template object so the client renders it without a second read.
      type MergedAssignment = Partial<
        Omit<NonNullable<typeof assignment>, "sandboxTemplate">
      > & { sandboxTemplate: SandpackTemplate };
      let assignmentWithTemplate: typeof assignment | MergedAssignment =
        assignment;

      const submissionMode = assignment?.submissionMode;
      const isSandboxMode =
        submissionMode !== "WORKSPACE" && submissionMode !== "EXTERNAL_LINK";

      if (isSandboxMode) {
        const locRow = await ctx.db.attachment.findUnique({
          where: { id: assignmentId },
          select: locatorSelect,
        });
        const locator = locRow ? locatorFrom(locRow) : null;

        if (locator) {
          const sandboxTemplate = await readSandpackTemplate(locator);
          const submissionFiles =
            submission && submissionId
              ? await readSubmission(locator, submissionId)
              : null;

          if (sandboxTemplate && typeof sandboxTemplate === "object") {
            const mergedTemplate = mergeForAudience(
              sandboxTemplate as SandpackTemplate,
              submissionFiles,
              "instructor",
            );
            assignmentWithTemplate = {
              ...assignment,
              sandboxTemplate: mergedTemplate,
            };
            if (submission) {
              hydratedSubmission = {
                ...submission,
                data: mergedTemplate.files ?? submission.data,
              };
            }
          } else if (submission && submissionFiles) {
            hydratedSubmission = { ...submission, data: submissionFiles };
          }
        }
      }

      return {
        assignment: assignmentWithTemplate,
        submissions,
        submission: hydratedSubmission,
      };
    }),

  getTutorStudentAssignmentsData: protectedProcedure
    .input(z.object({ userId: z.string() }))
    .query(async ({ ctx, input }) => {
      // Check if current user is a student (should redirect)
      if (ctx.session.user.role === "STUDENT") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Students cannot access this page",
        });
      }
      // `userId` is a username here; a mentor may only target their own mentees.
      const userId = await resolveTargetUsername(ctx, input.userId);
      const currentUser = ctx.session.user;

      // Fetch student profile
      const student = await ctx.db.user.findUnique({
        where: { username: userId },
        select: {
          username: true,
          name: true,
          image: true,
          email: true,
          enrolledUsers: {
            select: {
              courseId: true,
              mentorUsername: true,
            },
          },
        },
      });

      if (!student) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Student not found",
        });
      }

      // Fetch simple courses for the user
      const courses = await ctx.db.course.findMany({
        where: {
          enrolledUsers: {
            some: {
              username: userId,
            },
          },
        },
        select: {
          id: true,
          title: true,
        },
      });

      // Fetch courses with assignments based on role
      const coursesWithAssignments = await ctx.db.course.findMany({
        where: {
          id: {
            in: courses.map((course) => course.id),
          },
          ...(currentUser.role === "MENTOR" && {
            classes: {
              some: {
                attachments: {
                  some: {
                    submissions: {
                      some: {
                        status: "SUBMITTED",
                        enrolledUser: {
                          mentorUsername: currentUser.username,
                        },
                      },
                    },
                  },
                },
              },
            },
          }),
        },
        select: {
          id: true,
          title: true,
          image: true,
          startDate: true,
          endDate: true,
          isPublished: true,
          createdAt: true,
          updatedAt: true,
          createdById: true,
          classes: {
            select: {
              id: true,
              createdAt: true,
              attachments: {
                where: {
                  attachmentType: "ASSIGNMENT",
                  ...(currentUser.role === "MENTOR" && {
                    submissions: {
                      some: {
                        status: "SUBMITTED",
                        enrolledUser: {
                          mentorUsername: currentUser.username,
                        },
                      },
                    },
                  }),
                },
                select: {
                  id: true,
                  title: true,
                  submissionMode: true,
                  dueDate: true,
                  class: {
                    select: {
                      id: true,
                      title: true,
                    },
                  },
                  submissions: {
                    where: {
                      status: "SUBMITTED",
                      enrolledUser: {
                        username: userId,
                        ...(currentUser.role === "MENTOR" && {
                          mentorUsername: currentUser.username,
                        }),
                      },
                    },
                    select: {
                      id: true,
                      submissionDate: true,
                      points: {
                        select: {
                          id: true,
                          score: true,
                        },
                      },
                      enrolledUser: {
                        select: {
                          mentorUsername: true,
                        },
                      },
                    },
                  },
                },
              },
            },
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      });

      // Sort assignments
      const sortedAssignments = coursesWithAssignments.map((course) => ({
        ...course,
        classes: course.classes
          .map((cls) => ({
            ...cls,
            attachments: cls.attachments.sort((a, b) =>
              a.title.localeCompare(b.title),
            ),
          }))
          .sort(
            (a, b) =>
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
          ),
      }));

      return {
        courses,
        sortedAssignments,
        userId,
        student,
      };
    }),

  getCourseStudentStats: protectedProcedure
    .input(z.object({ courseId: z.string() }))
    .query(async ({ ctx, input }) => {
      if (ctx.session.user.role === "STUDENT") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Students cannot access course stats",
        });
      }
      await requireCourseReadAccess(ctx, input.courseId);
      const currentUser = ctx.session.user;

      const totalAssignments = await ctx.db.attachment.count({
        where: {
          attachmentType: "ASSIGNMENT",
          OR: [
            { courseId: input.courseId },
            { class: { courseId: input.courseId } },
          ],
        },
      });

      const enrolledUserFilter =
        currentUser.role === "MENTOR"
          ? {
              courseId: input.courseId,
              mentorUsername: currentUser.username,
            }
          : { courseId: input.courseId };

      const submissions = await ctx.db.submission.findMany({
        where: {
          status: "SUBMITTED",
          enrolledUser: enrolledUserFilter,
        },
        select: {
          id: true,
          enrolledUser: { select: { username: true } },
          points: { select: { id: true, category: true } },
          attachmentId: true,
          testRuns: {
            where: { trigger: { not: SELF_REPORTED_TEST_TRIGGER } },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { status: true },
          },
        },
      });

      const byUser = new Map<
        string,
        {
          submitted: Set<string>;
          evaluated: Set<string>;
          testsPassed: Set<string>;
          testsFailed: Set<string>;
        }
      >();
      submissions.forEach((s) => {
        const u = s.enrolledUser.username;
        const cur = byUser.get(u) ?? {
          submitted: new Set<string>(),
          evaluated: new Set<string>(),
          testsPassed: new Set<string>(),
          testsFailed: new Set<string>(),
        };
        cur.submitted.add(s.attachmentId);
        if (s.points.length > 0) cur.evaluated.add(s.attachmentId);
        const latestRun = s.testRuns[0]?.status;
        if (latestRun === "PASSED") cur.testsPassed.add(s.attachmentId);
        if (latestRun === "FAILED" || latestRun === "ERROR")
          cur.testsFailed.add(s.attachmentId);
        byUser.set(u, cur);
      });

      const stats: Record<
        string,
        {
          submitted: number;
          evaluated: number;
          testsPassed: number;
          testsFailed: number;
        }
      > = {};
      byUser.forEach((v, k) => {
        stats[k] = {
          submitted: v.submitted.size,
          evaluated: v.evaluated.size,
          testsPassed: v.testsPassed.size,
          testsFailed: v.testsFailed.size,
        };
      });

      return {
        totalAssignments,
        stats,
      };
    }),

  getAssignmentsDashboardData: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    // Check if current user is a student (should redirect)
    if (currentUser.role === "STUDENT") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Students cannot access this page",
      });
    }

    // Fetch students with complex includes
    const students = await ctx.db.user.findMany({
      where: {
        role: "STUDENT",
        organizationId: currentUser.organizationId ?? "",
        ...(currentUser.role === "MENTOR" && {
          enrolledUsers: {
            some: {
              mentorUsername: currentUser.username,
            },
          },
        }),
      },
      include: {
        course: { where: { isPersonal: false } },
        enrolledUsers: true,
      },
    });

    // Fetch courses with complex includes
    const courses = await ctx.db.course.findMany({
      where: {
        ...(currentUser.role === "MENTOR"
          ? {
              enrolledUsers: {
                some: {
                  mentorUsername: currentUser.username,
                },
              },
            }
          : {
              enrolledUsers: {
                some: {
                  username: currentUser.username,
                },
              },
            }),
      },
      orderBy: {
        createdAt: "asc",
      },
      include: {
        classes: true,
        createdBy: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
            email: true,
            role: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        _count: {
          select: {
            classes: true,
          },
        },
        courseAdmins: {
          select: {
            id: true,
            username: true,
            name: true,
            image: true,
            email: true,
            role: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    return {
      students,
      courses,
      currentUser,
    };
  }),

  updateWorkspaceConfig: protectedProcedure
    .input(
      z.object({
        assignmentId: z.string(),
        framework: z.string().optional(),
        setupCommand: z.string().nullable().optional(),
        devCommand: z.string().nullable().optional(),
        testCommand: z.string().nullable().optional(),
        previewPorts: z.array(z.number().int().min(1).max(65535)).optional(),
        readonlyPaths: z.array(z.string()).optional(),
        grading: z.any().optional(),
        publicTestMetadata: z.any().optional(),
        defaultProvider: z.enum(["LOCAL", "SSH"]).optional(),
        testCases: z.array(workspaceTestCaseInput).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireAssignmentManageAccess(ctx, input.assignmentId);
      const defaults = defaultWorkspaceConfig();

      const config = await ctx.db.assignmentConfig.upsert({
        where: { assignmentId: input.assignmentId },
        create: {
          assignmentId: input.assignmentId,
          framework: input.framework ?? defaults.framework,
          setupCommand: input.setupCommand ?? defaults.setupCommand,
          devCommand: input.devCommand ?? defaults.devCommand,
          testCommand: input.testCommand ?? defaults.testCommand,
          previewPorts: input.previewPorts ?? defaults.previewPorts,
          readonlyPaths: input.readonlyPaths ?? defaults.readonlyPaths,
          grading: (input.grading ?? defaults.grading) as never,
          publicTestMetadata: (input.publicTestMetadata ??
            defaults.publicTestMetadata) as never,
          defaultProvider: input.defaultProvider ?? defaults.defaultProvider,
        },
        update: {
          framework: input.framework,
          setupCommand: input.setupCommand,
          devCommand: input.devCommand,
          testCommand: input.testCommand,
          previewPorts: input.previewPorts,
          readonlyPaths: input.readonlyPaths,
          grading:
            input.grading === undefined ? undefined : (input.grading as never),
          publicTestMetadata:
            input.publicTestMetadata === undefined
              ? undefined
              : (input.publicTestMetadata as never),
          defaultProvider: input.defaultProvider,
        },
      });

      await ctx.db.attachment.update({
        where: { id: input.assignmentId },
        data: { submissionMode: "WORKSPACE" },
      });

      if (input.testCases) {
        await ctx.db.assignmentTestCase.deleteMany({
          where: { assignmentId: input.assignmentId },
        });
        if (input.testCases.length > 0) {
          await ctx.db.assignmentTestCase.createMany({
            data: input.testCases.map((testCase) => ({
              assignmentId: input.assignmentId,
              title: testCase.title,
              visibility: testCase.visibility,
              command: testCase.command,
              points: testCase.points,
              timeoutMs: testCase.timeoutMs,
              metadata: testCase.metadata ?? {},
              artifactId: testCase.artifactId ?? null,
            })),
          });
        }
      }

      const testCases = await ctx.db.assignmentTestCase.findMany({
        where: { assignmentId: input.assignmentId },
        orderBy: [{ visibility: "asc" }, { createdAt: "asc" }],
      });

      return {
        config,
        testCases,
      };
    }),

  createWorkspaceStarterUpload: protectedProcedure
    .input(
      z.object({
        assignmentId: z.string(),
        artifact: workspaceArtifactUploadInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireAssignmentManageAccess(ctx, input.assignmentId);
      const objectKey = buildWorkspaceObjectKey({
        assignmentId: input.assignmentId,
        kind: input.artifact.kind,
        fileName: input.artifact.fileName,
      });

      await ctx.db.assignmentArtifact.updateMany({
        where: {
          assignmentId: input.assignmentId,
          submissionId: null,
          kind: input.artifact.kind,
          isLatest: true,
        },
        data: { isLatest: false },
      });

      const artifact = await ctx.db.assignmentArtifact.create({
        data: {
          assignmentId: input.assignmentId,
          kind: input.artifact.kind,
          bucket: workspaceArtifactBucket,
          objectKey,
          fileName: input.artifact.fileName,
          mimeType: input.artifact.mimeType,
          sizeBytes:
            input.artifact.sizeBytes === undefined
              ? null
              : BigInt(input.artifact.sizeBytes),
          checksum: input.artifact.checksum ?? null,
          manifest: input.artifact.manifest ?? {},
          createdById: ctx.session.user.id,
        },
      });

      const uploadUrl = await getArtifactUploadUrl({
        objectKey,
        mimeType: input.artifact.mimeType,
        checksum: input.artifact.checksum,
      });

      return { artifact, uploadUrl };
    }),
});
