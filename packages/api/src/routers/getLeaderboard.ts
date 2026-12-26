import { z } from "zod";

import { runsCourses } from "@tutly/auth/roles";

import type { RankingScope } from "../lib/leaderboard";
import type { TRPCContext } from "../trpc";
import { requireCourseReadAccess, requireUser } from "../lib/authorization";
import {
  getLegacyTotals,
  getRankingPage,
  getStanding,
} from "../lib/leaderboard";
import {
  courseIdSchema,
  paginationSchema,
  toPage,
  usernameSchema,
} from "../schemas/common";
import {
  createTRPCRouter,
  mentorProcedure,
  permissionProcedure,
} from "../trpc";

/** The viewer's courses, oldest enrolment first, with their mentor in each. */
async function getEnrolledCourses(ctx: TRPCContext) {
  const currentUser = requireUser(ctx);
  const enrolments = await ctx.db.enrolledUsers.findMany({
    where: { username: currentUser.username, courseId: { not: null } },
    select: {
      mentorUsername: true,
      course: { select: { id: true, title: true, isPublished: true } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  const courses = new Map<
    string,
    {
      id: string;
      title: string;
      isPublished: boolean;
      mentorUsername: string | null;
    }
  >();
  for (const { course, mentorUsername } of enrolments) {
    if (!course) continue;
    const known = courses.get(course.id);
    if (!known) courses.set(course.id, { ...course, mentorUsername });
    else known.mentorUsername ??= mentorUsername;
  }
  return [...courses.values()].filter(
    (course) => runsCourses(currentUser.role) || course.isPublished,
  );
}

async function getCourseMentors(ctx: TRPCContext, courseIds: Array<string>) {
  const currentUser = requireUser(ctx);
  if (!runsCourses(currentUser.role)) return [];
  const mentors = await ctx.db.enrolledUsers.findMany({
    where: {
      courseId: { in: courseIds },
      user: { role: "MENTOR", organizationId: currentUser.organizationId },
    },
    select: {
      courseId: true,
      user: {
        select: {
          id: true,
          username: true,
          name: true,
          image: true,
          mobile: true,
        },
      },
    },
    distinct: ["username", "courseId"],
    orderBy: [{ username: "asc" }, { courseId: "asc" }],
  });
  return mentors.map(({ user, courseId }) => ({ ...user, courseId }));
}

/** The viewer's own mentor group in a course, or null without a mentor. */
async function getGroupScope(
  ctx: TRPCContext,
  courseId: string,
): Promise<(RankingScope & { mentorUsername: string }) | null> {
  await requireCourseReadAccess(ctx, courseId);
  const viewer = requireUser(ctx);
  const enrolment = await ctx.db.enrolledUsers.findFirst({
    where: {
      username: viewer.username,
      courseId,
      mentorUsername: { not: null },
    },
    select: { mentorUsername: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return enrolment?.mentorUsername
    ? { courseId, mentorUsername: enrolment.mentorUsername, viewer }
    : null;
}

export const leaderboardRouter = createTRPCRouter({
  getFilters: permissionProcedure("leaderboard", "read").query(
    async ({ ctx }) => {
      const courses = await getEnrolledCourses(ctx);
      const mentors = await getCourseMentors(
        ctx,
        courses.map((course) => course.id),
      );
      return { courses, mentors };
    },
  ),

  getGroupRanking: permissionProcedure("leaderboard", "read")
    .input(paginationSchema.extend({ courseId: courseIdSchema }))
    .query(async ({ ctx, input }) => {
      const { courseId, page, limit } = input;
      const scope = await getGroupScope(ctx, courseId);
      return {
        courseId,
        mentorUsername: scope?.mentorUsername ?? null,
        ...(scope
          ? await getRankingPage(ctx.db, scope, { page, limit })
          : toPage([], 0, { page, limit })),
      };
    }),

  getCourseRanking: mentorProcedure
    .input(
      paginationSchema.extend({
        courseId: courseIdSchema,
        mentorUsername: usernameSchema.optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { courseId, page, limit } = input;
      const currentUser = ctx.session.user;
      await requireCourseReadAccess(ctx, courseId);
      const mentorUsername =
        currentUser.role === "MENTOR"
          ? currentUser.username
          : input.mentorUsername;
      return {
        courseId,
        ...(await getRankingPage(
          ctx.db,
          { courseId, mentorUsername },
          { page, limit },
        )),
      };
    }),

  getStanding: permissionProcedure("leaderboard", "read")
    .input(z.object({ courseId: courseIdSchema, since: z.date() }))
    .query(async ({ ctx, input }) => {
      const scope = await getGroupScope(ctx, input.courseId);
      if (!scope) return null;
      return {
        mentorUsername: scope.mentorUsername,
        ...(await getStanding(
          ctx.db,
          scope,
          ctx.session.user.username,
          input.since,
        )),
      };
    }),

  /** Kept for installed apps; new clients use `getGroupRanking`. */
  getLeaderboardData: permissionProcedure("leaderboard", "read").query(
    async ({ ctx }) => {
      const currentUser = ctx.session.user;
      const courses = await getEnrolledCourses(ctx);
      const titles = new Map(courses.map((course) => [course.id, course]));

      const totals = await getLegacyTotals(
        ctx.db,
        courses.flatMap(({ id, mentorUsername }) =>
          mentorUsername
            ? [{ courseId: id, mentorUsername, viewer: currentUser }]
            : [],
        ),
      );

      return {
        currentUser,
        submissions: totals.map((row) => ({
          id: row.id,
          totalPoints: row.totalPoints,
          submissionDate: row.submissionDate,
          enrolledUser: {
            user: {
              id: row.userId,
              name: row.name,
              username: row.username,
              image: row.image,
            },
            mentor: { username: row.mentorUsername ?? currentUser.username },
          },
          assignment: {
            class: {
              course: {
                id: row.courseId,
                title: titles.get(row.courseId)?.title ?? "",
              },
            },
          },
        })),
        courses,
      };
    },
  ),

  /** Kept for installed apps; new clients use `getCourseRanking`. */
  getTutorLeaderboardData: mentorProcedure
    .input(
      z.object({
        course: z.string().optional(),
        mentor: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      const { course, mentor } = input;

      // `course` was taken straight from input into the submissions filter, so
      // any authenticated user could read any course's submissions. Checked
      // outside the try so the denial is not flattened into a generic failure.
      if (course) {
        await requireCourseReadAccess(ctx, course);
      }

      const courses = await getEnrolledCourses(ctx);
      const mentors = await getCourseMentors(
        ctx,
        courses.map(({ id }) => id),
      );

      const totals = course
        ? await getLegacyTotals(ctx.db, [
            {
              courseId: course,
              mentorUsername:
                currentUser.role === "MENTOR"
                  ? currentUser.username
                  : undefined,
            },
          ])
        : [];

      return {
        submissions: totals.map((row, index) => ({
          id: row.id,
          totalPoints: row.totalPoints,
          rank: index + 1,
          enrolledUser: {
            user: {
              id: row.userId,
              name: row.name,
              username: row.username,
              image: row.image,
            },
            mentor: row.mentorUsername
              ? { username: row.mentorUsername }
              : null,
          },
          assignment: { class: { course: { id: row.courseId } } },
        })),
        courses,
        currentUser,
        mentors,
        selectedCourse: course,
        selectedMentor: mentor,
      };
    }),
});
