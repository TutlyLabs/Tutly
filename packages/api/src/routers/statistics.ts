import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { SessionUser } from "@tutly/auth/session";
import { Prisma } from "@tutly/db/client";

import type { PaginationInput } from "../schemas/common";
import type { TRPCContext } from "../trpc";
import {
  requireCourseReadAccess,
  requireUser,
  resolveTargetMentorUsername,
  resolveTargetUsername,
} from "../lib/authorization";
import {
  assignmentsOf,
  getWorkByAssignment,
  getWorkTotals,
  pointsCtes,
} from "../lib/points";
import { paginationSchema, toPage } from "../schemas/common";
import { createTRPCRouter, mentorProcedure, protectedProcedure } from "../trpc";

const menteesInput = z.object({
  courseId: z.string(),
  mentorUsername: z.string().optional(),
});

const searchInput = { search: z.string().trim().max(100).optional() };

function courseMembersWhere(
  user: SessionUser,
  role: "STUDENT" | "MENTOR",
  enrolment: Prisma.EnrolledUsersWhereInput,
): Prisma.UserWhereInput {
  return {
    role,
    enrolledUsers: { some: enrolment },
    ...(user.organizationId
      ? { organizationId: user.organizationId }
      : { id: user.id }),
  };
}

const memberSelect = (courseId: string) =>
  ({
    id: true,
    username: true,
    name: true,
    image: true,
    mobile: true,
    enrolledUsers: {
      where: { courseId },
      select: { courseId: true, mentorUsername: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    },
  }) satisfies Prisma.UserSelect;

/** Undefined for roles that have no mentees to see. */
async function resolveMenteesWhere(
  ctx: TRPCContext,
  input: z.infer<typeof menteesInput>,
) {
  const currentUser = requireUser(ctx);
  await requireCourseReadAccess(ctx, input.courseId);
  const requestedMentor = input.mentorUsername
    ? await resolveTargetMentorUsername(ctx, input.mentorUsername)
    : undefined;
  if (
    !requestedMentor &&
    currentUser.role !== "INSTRUCTOR" &&
    currentUser.role !== "MENTOR"
  ) {
    return undefined;
  }
  const mentorUsername =
    requestedMentor ??
    (currentUser.role === "MENTOR" ? currentUser.username : undefined);
  return courseMembersWhere(currentUser, "STUDENT", {
    courseId: input.courseId,
    ...(mentorUsername && { mentorUsername }),
  });
}

async function listMembers(
  ctx: TRPCContext,
  members: Prisma.UserWhereInput | undefined,
  input: PaginationInput & { courseId: string; search?: string },
) {
  if (!members) return toPage([], 0, input);
  const contains = { contains: input.search, mode: "insensitive" as const };
  const where = {
    ...members,
    ...(input.search && {
      OR: [{ name: contains }, { username: contains }, { mobile: contains }],
    }),
  };
  const [users, total] = await Promise.all([
    ctx.db.user.findMany({
      where,
      select: memberSelect(input.courseId),
      orderBy: { username: "asc" },
      skip: (input.page - 1) * input.limit,
      take: input.limit,
    }),
    ctx.db.user.count({ where }),
  ]);
  return toPage(users, total, input);
}

/** Undefined for roles whose charts stay empty. */
function workScope(
  user: SessionUser,
  courseId: string,
  mentorUsername: string | undefined,
): { work: Prisma.Sql; students: Prisma.UserWhereInput } | undefined {
  if (mentorUsername !== undefined) {
    return {
      work: Prisma.sql`e."courseId" = ${courseId} and e."mentorUsername" = ${mentorUsername}`,
      students: {
        role: "STUDENT",
        enrolledUsers: { some: { courseId, mentorUsername } },
      },
    };
  }
  if (user.role !== "INSTRUCTOR") return undefined;
  return {
    work: Prisma.sql`e."courseId" = ${courseId}`,
    students: { role: "STUDENT", enrolledUsers: { some: { courseId } } },
  };
}

export const statisticsRouter = createTRPCRouter({
  getPiechartData: protectedProcedure
    .input(
      z.object({
        courseId: z.string(),
        mentorUsername: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      await requireCourseReadAccess(ctx, input.courseId);
      const requestedMentor = input.mentorUsername
        ? await resolveTargetMentorUsername(ctx, input.mentorUsername)
        : undefined;
      const targetMentor = requestedMentor ?? currentUser.username;
      const scope = workScope(
        currentUser,
        input.courseId,
        currentUser.role === "MENTOR" || requestedMentor
          ? targetMentor
          : undefined,
      );
      const [work, students, assignments] = await Promise.all([
        scope && getWorkTotals(ctx.db, scope.work),
        scope && ctx.db.user.count({ where: scope.students }),
        ctx.db.attachment.count({ where: assignmentsOf([input.courseId]) }),
      ]);
      const submitted = work?.assignments ?? 0;
      const evaluated = work?.evaluatedAssignments ?? 0;

      return [
        evaluated,
        submitted - evaluated,
        assignments * (students ?? 0) - submitted,
      ];
    }),

  /** Counts every attempt, unlike the pie chart, which counts assignments. */
  getEvaluationStats: protectedProcedure
    .input(menteesInput)
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      await requireCourseReadAccess(ctx, input.courseId);
      const requestedMentor = input.mentorUsername
        ? await resolveTargetMentorUsername(ctx, input.mentorUsername)
        : undefined;
      const scope = workScope(
        currentUser,
        input.courseId,
        requestedMentor ??
          (currentUser.role === "MENTOR" ? currentUser.username : undefined),
      );
      if (!scope) return { submissions: 0, evaluated: 0 };
      const [row] = await ctx.db.$queryRaw<
        Array<{ submissions: number; evaluated: number }>
      >`
        with ${pointsCtes(scope.work)}
        select count(*)::int as submissions,
          (count(*) filter (where marks > 0))::int as evaluated
        from attempts`;
      return row ?? { submissions: 0, evaluated: 0 };
    }),

  getLinechartData: protectedProcedure
    .input(
      z.object({
        courseId: z.string(),
        menteesCount: z.number(),
        mentorUsername: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      await requireCourseReadAccess(ctx, input.courseId);
      const requestedMentor = input.mentorUsername
        ? await resolveTargetMentorUsername(ctx, input.mentorUsername)
        : undefined;
      const targetMentor = requestedMentor ?? currentUser.username;
      let attendanceWhere: Prisma.AttendanceWhereInput | undefined;
      if (currentUser.role === "MENTOR" || requestedMentor) {
        attendanceWhere = {
          user: {
            enrolledUsers: {
              some: {
                mentorUsername: targetMentor,
              },
            },
          },
          attended: true,
          class: { courseId: input.courseId },
        };
      } else if (currentUser.role === "INSTRUCTOR") {
        attendanceWhere = {
          user: { role: "STUDENT" },
          attended: true,
          class: { courseId: input.courseId },
        };
      }
      const eligibleWhere: Prisma.UserWhereInput = {
        role: "STUDENT",
        enrolledUsers: {
          some: {
            courseId: input.courseId,
            ...(currentUser.role === "MENTOR" || requestedMentor
              ? { mentorUsername: targetMentor }
              : {}),
          },
        },
      };

      const [getAllClasses, totalEligible, attendance] = await Promise.all([
        ctx.db.class.findMany({
          where: { courseId: input.courseId },
          select: { id: true, title: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        }),
        ctx.db.user.count({ where: eligibleWhere }),
        attendanceWhere
          ? ctx.db.attendance.groupBy({
              by: ["classId"],
              where: attendanceWhere,
              _count: true,
            })
          : [],
      ]);
      const attendeesByClass = new Map(
        attendance.map((row) => [row.classId, row._count]),
      );

      return getAllClasses.map((classData) => {
        const attendees = attendeesByClass.get(classData.id) ?? 0;
        return {
          class: classData.createdAt.toISOString().split("T")[0] ?? "",
          title: classData.title,
          attendees,
          absentees: Math.max(0, totalEligible - attendees),
          totalEligible,
        };
      });
    }),

  getBarchartData: protectedProcedure
    .input(
      z.object({
        courseId: z.string(),
        mentorUsername: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      await requireCourseReadAccess(ctx, input.courseId);
      const requestedMentor = input.mentorUsername
        ? await resolveTargetMentorUsername(ctx, input.mentorUsername)
        : undefined;
      const targetMentor = requestedMentor ?? currentUser.username;
      const workWhere =
        currentUser.role === "MENTOR" || requestedMentor
          ? Prisma.sql`e."courseId" = ${input.courseId} and e."mentorUsername" = ${targetMentor}`
          : Prisma.sql`e."courseId" = ${input.courseId}`;

      const eligibleStudentsWhere: Prisma.UserWhereInput = {
        role: "STUDENT",
        enrolledUsers: {
          some: {
            courseId: input.courseId,
            ...(currentUser.role === "MENTOR" || requestedMentor
              ? { mentorUsername: targetMentor }
              : {}),
          },
        },
      };

      const [assignments, totalEligible, work] = await Promise.all([
        ctx.db.attachment.findMany({
          where: assignmentsOf([input.courseId]),
          select: {
            id: true,
            title: true,
            dueDate: true,
            maxSubmissions: true,
          },
          orderBy: { createdAt: "asc" },
        }),
        ctx.db.user.count({ where: eligibleStudentsWhere }),
        getWorkByAssignment(ctx.db, workWhere),
      ]);

      return assignments.map((a) => {
        const total = work.get(a.id)?.submitted ?? 0;
        const evaluated = work.get(a.id)?.evaluated ?? 0;
        const pending = total - evaluated;
        const notSubmitted = Math.max(0, totalEligible - total);
        const overdue = a.dueDate
          ? new Date(a.dueDate as unknown as string).getTime() < Date.now()
          : false;
        return {
          assignment: a.title,
          submissions: total,
          evaluated,
          pending,
          notSubmitted,
          totalEligible,
          maxSubmissions: a.maxSubmissions,
          overdue,
          dueDate: a.dueDate ?? null,
        };
      });
    }),

  getAllMentees: mentorProcedure
    .input(
      z.object({
        courseId: z.string(),
        mentorUsername: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      await requireCourseReadAccess(ctx, input.courseId);
      const requestedMentor = input.mentorUsername
        ? await resolveTargetMentorUsername(ctx, input.mentorUsername)
        : undefined;
      const targetMentor = requestedMentor ?? currentUser.username;
      if (
        !requestedMentor &&
        currentUser.role !== "INSTRUCTOR" &&
        currentUser.role !== "MENTOR"
      ) {
        return [];
      }
      return ctx.db.user.findMany({
        where: courseMembersWhere(currentUser, "STUDENT", {
          courseId: input.courseId,
          ...(currentUser.role === "MENTOR" || requestedMentor
            ? { mentorUsername: targetMentor }
            : {}),
        }),
        select: memberSelect(input.courseId),
      });
    }),

  /** Kept for installed apps, like `getAllMentees`; new clients page. */
  getAllMentors: mentorProcedure
    .input(
      z.object({
        courseId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      await requireCourseReadAccess(ctx, input.courseId);
      return ctx.db.user.findMany({
        where: courseMembersWhere(currentUser, "MENTOR", {
          courseId: input.courseId,
        }),
        select: memberSelect(input.courseId),
      });
    }),

  countMentees: mentorProcedure
    .input(menteesInput)
    .query(async ({ ctx, input }) => {
      const where = await resolveMenteesWhere(ctx, input);
      return { count: where ? await ctx.db.user.count({ where }) : 0 };
    }),

  /** Held until now, so a class that is planned does not count yet. */
  countClasses: mentorProcedure
    .input(z.object({ courseId: z.string() }))
    .query(async ({ ctx, input: { courseId } }) => {
      await requireCourseReadAccess(ctx, courseId);
      const isPast = { lte: new Date() };
      const count = await ctx.db.class.count({
        where: {
          courseId,
          OR: [{ startTime: isPast }, { startTime: null, createdAt: isPast }],
        },
      });
      return { count };
    }),

  listMentees: mentorProcedure
    .input(paginationSchema.extend({ ...menteesInput.shape, ...searchInput }))
    .query(async ({ ctx, input }) => {
      const where = await resolveMenteesWhere(ctx, input);
      return listMembers(ctx, where, input);
    }),

  listMentors: mentorProcedure
    .input(paginationSchema.extend({ courseId: z.string(), ...searchInput }))
    .query(async ({ ctx, input }) => {
      await requireCourseReadAccess(ctx, input.courseId);
      const where = courseMembersWhere(ctx.session.user, "MENTOR", {
        courseId: input.courseId,
      });
      return listMembers(ctx, where, input);
    }),

  studentBarchartData: protectedProcedure
    .input(
      z.object({
        courseId: z.string(),
        studentUsername: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      await requireCourseReadAccess(ctx, input.courseId);
      const targetStudent = await resolveTargetUsername(
        ctx,
        input.studentUsername,
        input.courseId,
      );
      const [work, assignments] = await Promise.all([
        getWorkTotals(
          ctx.db,
          Prisma.sql`e.username = ${targetStudent} and e."courseId" = ${input.courseId}`,
        ),
        ctx.db.attachment.count({ where: assignmentsOf([input.courseId]) }),
      ]);
      return {
        evaluated: work.evaluatedAssignments,
        unreviewed: work.assignments - work.evaluatedAssignments,
        unsubmitted: assignments - work.assignments,
        totalPoints: work.points,
      };
    }),

  studentHeatmapData: protectedProcedure
    .input(
      z.object({
        courseId: z.string(),
        studentUsername: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      await requireCourseReadAccess(ctx, input.courseId);
      const targetStudent = await resolveTargetUsername(
        ctx,
        input.studentUsername,
        input.courseId,
      );
      const attendance = await ctx.db.attendance.findMany({
        where: {
          username: targetStudent,
          AND: {
            class: {
              course: {
                id: input.courseId,
              },
            },
          },
        },
        select: {
          attendedDuration: true,
          class: {
            select: {
              id: true,
              title: true,
              createdAt: true,
            },
          },
        },
      });
      const attendanceDates: Array<string> = [];
      const attendanceDetails: Record<
        string,
        { duration: number | null; classId: string; title: string }
      > = {};
      attendance.forEach((attendanceData) => {
        const dateStr =
          attendanceData.class.createdAt.toISOString().split("T")[0] ?? "";
        attendanceDates.push(dateStr);
        attendanceDetails[dateStr] = {
          duration: attendanceData.attendedDuration,
          classId: attendanceData.class.id,
          title: attendanceData.class.title,
        };
      });

      const getAllClasses = await ctx.db.class.findMany({
        where: {
          courseId: input.courseId,
          Attendence: {
            some: {},
          },
        },
        select: {
          id: true,
          title: true,
          createdAt: true,
        },
        orderBy: {
          createdAt: "asc",
        },
      });
      const classes: Array<string> = [];
      const classDetails: Record<string, { classId: string; title: string }> =
        {};
      getAllClasses.forEach((classData) => {
        const dateStr = classData.createdAt.toISOString().split("T")[0] ?? "";
        classes.push(dateStr);
        classDetails[dateStr] = {
          classId: classData.id,
          title: classData.title,
        };
      });

      // Get all classes without attendance uploaded
      const classesWithoutAttendance = await ctx.db.class.findMany({
        where: {
          courseId: input.courseId,
          Attendence: {
            none: {},
          },
        },
        select: {
          id: true,
          title: true,
          createdAt: true,
        },
        orderBy: {
          createdAt: "asc",
        },
      });
      const classesNoAttendance: Array<string> = [];
      classesWithoutAttendance.forEach((classData) => {
        const dateStr = classData.createdAt.toISOString().split("T")[0] ?? "";
        classesNoAttendance.push(dateStr);
        classDetails[dateStr] = {
          classId: classData.id,
          title: classData.title,
        };
      });

      return {
        classes,
        attendanceDates,
        classesNoAttendance,
        attendanceDetails,
        classDetails,
      };
    }),

  getStatisticsPageData: protectedProcedure
    .input(
      z.object({
        courseId: z.string(),
        mentorUsername: z.string().optional(),
        studentUsername: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      const { courseId, studentUsername } = input;

      if (currentUser.role !== "INSTRUCTOR" && currentUser.role !== "MENTOR") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Statistics are only available to instructors and mentors",
        });
      }

      const enrollment = await ctx.db.enrolledUsers.findFirst({
        where: { username: currentUser.username, courseId },
        select: { id: true },
      });
      if (!enrollment) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      }

      // A mentor may only ever see their own cohort; default the scope to them
      // rather than bouncing the browser through a redirect.
      if (
        currentUser.role === "MENTOR" &&
        input.mentorUsername &&
        input.mentorUsername !== currentUser.username
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You can only view your own statistics",
        });
      }
      const mentorUsername =
        currentUser.role === "MENTOR"
          ? currentUser.username
          : input.mentorUsername;

      return {
        courseId,
        mentorUsername,
        studentUsername,
        userRole: currentUser.role,
        username: currentUser.username,
      };
    }),
});
