import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { Prisma } from "@tutly/db/client";

import type { RosterRow, RosterScope } from "../lib/attendance";
import type { TRPCContext } from "../trpc";
import {
  getOverallAttendancePage,
  getRosterPage,
  getRosterSummary,
  OVERALL_SORTS,
  readOverallAttendance,
  readRoster,
  ROSTER_FILTERS,
  ROSTER_SORTS,
} from "../lib/attendance";
import { createAttendanceOnce } from "../lib/attendance-writes";
import {
  requireClassManageAccess,
  requireClassReadAccess,
  requireCourseManageAccess,
  requireCourseReadAccess,
  requireUser,
  requireUsernameInOrganization,
} from "../lib/authorization";
import { recordAct } from "../lib/engagement/record-act";
import { classIdSchema, paginationSchema } from "../schemas/common";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";
import { attendanceClass, sendRecording } from "../lib/attendance-class";
import { attendanceHistory } from "../lib/attendance-history";
import {
  attendanceOverview,
  attendanceStudents,
} from "../lib/attendance-overview";
import {
  openNames,
  placeName,
  requireStudentOf,
  saveReport,
  setAttended,
  setPresentFrom,
  uploadContext,
} from "../lib/attendance-report";
import {
  attendanceClassSchema,
  attendanceOverviewSchema,
  attendanceStudentsSchema,
  placeNameSchema,
  saveReportSchema,
  setAttendedSchema,
  setPresentFromSchema,
  studentsInputSchema,
  uploadContextSchema,
} from "../schemas/attendance";

type StudentData = {
  Duration: number;
  username: string;
  Joins?: Prisma.InputJsonValue;
};

const searchSchema = z.string().trim().max(100).optional();

const keysOf = <T extends object>(options: T) =>
  Object.keys(options) as [keyof T & string, ...Array<keyof T & string>];

async function getRosterScope(
  ctx: TRPCContext,
  classId: string,
): Promise<RosterScope> {
  const user = requireUser(ctx);
  const cls = await requireClassReadAccess(ctx, classId);
  return {
    classId,
    courseId: cls.courseId!,
    mentorUsername: user.role === "MENTOR" ? user.username : undefined,
  };
}

async function requireAttendanceManageAccess(ctx: TRPCContext, id: string) {
  const record = await ctx.db.attendance.findUnique({
    where: { id },
    select: { id: true, classId: true, username: true },
  });
  if (!record) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Attendance not found" });
  }
  const cls = await requireClassManageAccess(ctx, record.classId);
  await requireUsernameInOrganization(ctx, record.username);
  return { record, cls };
}

export const attendanceRouter = createTRPCRouter({
  postAttendance: permissionProcedure("attendance", "create")
    .input(
      z.object({
        classId: z.string(),
        data: z.array(z.record(z.string(), z.unknown())),
        maxInstructionDuration: z.number(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const cls = await requireClassManageAccess(ctx, input.classId);

      const parsedData = JSON.parse(
        JSON.stringify(input.data),
      ) as Array<StudentData>;

      // Attendance rows are keyed by a raw username from the payload; without
      // this the caller could write rows for users outside the course entirely.
      const usernames = [...new Set(parsedData.map((s) => s.username))];
      if (usernames.length > 0) {
        const enrolled = await ctx.db.enrolledUsers.findMany({
          where: { courseId: cls.courseId, username: { in: usernames } },
          select: { username: true },
        });
        const enrolledSet = new Set(enrolled.map((e) => e.username));
        if (usernames.some((username) => !enrolledSet.has(username))) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Attendance contains users not enrolled in this course",
          });
        }
      }

      const attendanceData: Array<Prisma.AttendanceCreateManyInput> =
        parsedData.map((student) => {
          const baseData = {
            classId: input.classId,
            username: student.username,
            attendedDuration: student.Duration,
            data: [student.Joins ?? {}] as Array<Prisma.InputJsonValue>,
          };

          if (student.Duration >= input.maxInstructionDuration) {
            return {
              ...baseData,
              attended: true,
            };
          }
          return baseData;
        });

      const uploaded = await createAttendanceOnce(
        ctx.db,
        input.classId,
        attendanceData,
      );
      recordAct(ctx.db, { type: "attendance.changed", classId: input.classId });
      return uploaded;
    }),

  getStudentAttendanceByClassId: protectedProcedure
    .input(
      z.object({
        classId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      await requireClassReadAccess(ctx, input.classId);

      // Check if any attendance has been uploaded for this class
      const attendanceCount = await ctx.db.attendance.count({
        where: {
          classId: input.classId,
        },
      });

      const attendanceUploaded = attendanceCount > 0;

      const attendance = await ctx.db.attendance.findFirst({
        where: {
          classId: input.classId,
          username: currentUser.username,
        },
        select: {
          username: true,
          attended: true,
          attendedDuration: true,
          data: true,
          user: {
            select: {
              name: true,
              image: true,
              email: true,
            },
          },
        },
      });

      return { attendance, attendanceUploaded };
    }),

  /** For reading reports in the browser: people, settled names, classes. */
  uploadContext: permissionProcedure("attendance", "create")
    .input(uploadContextSchema)
    .query(async ({ ctx, input }) => {
      await requireCourseManageAccess(ctx, input.courseId);
      return uploadContext(ctx.db, input.courseId);
    }),

  /** One class at a time, so that one bad file never holds up the others. */
  saveReport: permissionProcedure("attendance", "create")
    .input(saveReportSchema)
    .mutation(async ({ ctx, input }) => {
      const { id, courseId } = await requireClassManageAccess(
        ctx,
        input.classId,
      );
      const { username } = ctx.session.user;
      const saved = await saveReport(
        ctx.db,
        { id, courseId: courseId! },
        input,
        username,
      );
      recordAct(ctx.db, { type: "attendance.changed", classId: id });
      return saved;
    }),

  /** Names of all reports of a course that nobody has placed yet. */
  openNames: permissionProcedure("attendance", "create")
    .input(uploadContextSchema)
    .query(async ({ ctx, input }) => {
      await requireCourseManageAccess(ctx, input.courseId);
      return openNames(ctx.db, input.courseId);
    }),

  placeName: permissionProcedure("attendance", "create")
    .input(placeNameSchema)
    .mutation(async ({ ctx, input }) => {
      await requireCourseManageAccess(ctx, input.courseId);
      const placed = await placeName(ctx.db, input);
      if (input.username !== null) {
        const usernames = [input.username];
        for (const classId of placed.classIds)
          recordAct(ctx.db, { type: "attendance.changed", classId, usernames });
      }
      return placed;
    }),

  setPresentFrom: permissionProcedure("attendance", "create")
    .input(setPresentFromSchema)
    .mutation(async ({ ctx, input }) => {
      const { classId, presentFrom } = input;
      await requireClassManageAccess(ctx, classId);
      const { username } = ctx.session.user;
      const saved = await setPresentFrom(
        ctx.db,
        classId,
        presentFrom,
        username,
      );
      recordAct(ctx.db, { type: "attendance.changed", classId });
      return saved;
    }),

  /** "Was there after all", or was not. No later report changes it. */
  setAttended: permissionProcedure("attendance", "create")
    .input(setAttendedSchema)
    .mutation(async ({ ctx, input }) => {
      const { classId, username, attended } = input;
      const { courseId } = await requireClassManageAccess(ctx, classId);
      await requireStudentOf(ctx.db, courseId!, username);
      const by = ctx.session.user.username;
      const saved = await setAttended(ctx.db, classId, username, attended, by);
      recordAct(ctx.db, {
        type: "attendance.changed",
        classId,
        usernames: [username],
      });
      return saved;
    }),

  getMyCourseAttendance: protectedProcedure
    .input(z.object({ courseId: z.string() }))
    .query(async ({ ctx, input }) => {
      const records = await ctx.db.attendance.findMany({
        where: {
          username: ctx.session.user.username,
          class: { courseId: input.courseId },
        },
        select: {
          classId: true,
          attended: true,
          attendedDuration: true,
        },
      });
      return records;
    }),

  /** Every class of the viewer's courses, with what is still missing. */
  overview: permissionProcedure("attendance", "list")
    .output(attendanceOverviewSchema)
    .query(({ ctx }) => attendanceOverview(ctx.db, ctx.session.user)),

  /** One class: who uploaded, the numbers, and whether there is a recording. */
  classHead: permissionProcedure("attendance", "list")
    .input(z.object({ classId: classIdSchema }))
    .output(attendanceClassSchema)
    .query(async ({ ctx, input }) =>
      attendanceClass(ctx.db, await getRosterScope(ctx, input.classId)),
    ),

  /** A mentor tells the own students. Nobody is told twice. */
  sendRecording: permissionProcedure("notification", "notifyBulk")
    .input(z.object({ classId: classIdSchema }))
    .mutation(async ({ ctx, input }) => {
      const scope = await getRosterScope(ctx, input.classId);
      return sendRecording(ctx.db, scope, ctx.session.user);
    }),

  students: permissionProcedure("attendance", "list")
    .input(studentsInputSchema)
    .output(attendanceStudentsSchema)
    .query(async ({ ctx, input }) => {
      await requireCourseReadAccess(ctx, input.courseId);
      const { role, username } = ctx.session.user;
      const scope = {
        courseId: input.courseId,
        search: input.search,
        mentorUsername: role === "MENTOR" ? username : undefined,
      };
      return attendanceStudents(ctx.db, scope, input);
    }),

  deleteClassAttendance: permissionProcedure("attendance", "delete")
    .input(
      z.object({
        classId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireClassManageAccess(ctx, input.classId);

      const [attendance] = await ctx.db.$transaction([
        ctx.db.attendance.deleteMany({ where: { classId: input.classId } }),
        ctx.db.class.update({
          where: { id: input.classId },
          data: { attendanceReport: Prisma.DbNull },
          select: { id: true },
        }),
      ]);

      recordAct(ctx.db, { type: "attendance.changed", classId: input.classId });
      return attendance;
    }),

  updateAttendanceRecord: permissionProcedure("attendance", "create")
    .input(
      z.object({
        id: z.string(),
        username: z.string().trim().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { record, cls } = await requireAttendanceManageAccess(
        ctx,
        input.id,
      );
      if (record.username === input.username) return record;

      await requireUsernameInOrganization(ctx, input.username);
      const enrolled = await ctx.db.enrolledUsers.count({
        where: { courseId: cls.courseId, username: input.username },
      });
      if (enrolled === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "User is not enrolled in this course",
        });
      }

      const existing = await ctx.db.attendance.count({
        where: { classId: record.classId, username: input.username },
      });
      if (existing > 0) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Attendance already exists for this user in this class",
        });
      }

      const updated = await ctx.db.attendance.update({
        where: { id: record.id },
        data: { username: input.username },
        select: { id: true, classId: true, username: true },
      });
      recordAct(ctx.db, {
        type: "attendance.changed",
        classId: record.classId,
        usernames: [record.username, input.username],
      });
      return updated;
    }),

  deleteAttendanceRecord: permissionProcedure("attendance", "delete")
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { record } = await requireAttendanceManageAccess(ctx, input.id);
      await ctx.db.attendance.delete({ where: { id: record.id } });
      recordAct(ctx.db, {
        type: "attendance.changed",
        classId: record.classId,
        usernames: [record.username],
      });
      return { id: record.id };
    }),

  /** Every student at once, for installed apps. */
  getAttendanceOfAllStudents: permissionProcedure("attendance", "list").query(
    ({ ctx }) => readOverallAttendance(ctx.db, ctx.session.user),
  ),

  listOverallAttendance: permissionProcedure("attendance", "list")
    .input(
      paginationSchema.extend({
        search: searchSchema,
        sort: z.enum(keysOf(OVERALL_SORTS)).default("username"),
        direction: z.enum(["asc", "desc"]).default("asc"),
      }),
    )
    .query(({ ctx, input }) =>
      getOverallAttendancePage(ctx.db, ctx.session.user, input),
    ),

  getClassAttendanceSummary: permissionProcedure("attendance", "list")
    .input(z.object({ classId: classIdSchema, search: searchSchema }))
    .query(async ({ ctx, input }) => {
      const scope = await getRosterScope(ctx, input.classId);
      return getRosterSummary(ctx.db, scope, input.search);
    }),

  listClassAttendance: permissionProcedure("attendance", "list")
    .input(
      paginationSchema.extend({
        classId: classIdSchema,
        search: searchSchema,
        filter: z.enum(keysOf(ROSTER_FILTERS)).default("all"),
        sort: z.enum(keysOf(ROSTER_SORTS)).default("username"),
      }),
    )
    .query(async ({ ctx, input }) => {
      const scope = await getRosterScope(ctx, input.classId);
      const page = await getRosterPage(ctx.db, scope, input);
      const { startTime, createdAt } = await ctx.db.class.findUniqueOrThrow({
        where: { id: input.classId },
        select: { startTime: true, createdAt: true },
      });
      const histories = await attendanceHistory(ctx.db, {
        courseId: scope.courseId,
        usernames: page.items.map(({ username }) => username),
        until: startTime ?? createdAt,
      });
      const historyOf = new Map(histories.map((row) => [row.username, row]));
      return {
        ...page,
        items: page.items.map((row) => ({
          ...row,
          /** The last five classes up to this one, the oldest first. */
          last: historyOf.get(row.username)?.last ?? [],
          missedInARow: historyOf.get(row.username)?.missedInARow ?? 0,
        })),
      };
    }),

  /** Every student at once, for installed apps. */
  viewAttendanceByClassId: permissionProcedure("attendance", "list")
    .input(
      z.object({
        classId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const scope = await getRosterScope(ctx, input.classId);
      const roster = await readRoster(ctx.db, scope);
      const toUser = (row: RosterRow) => ({
        name: row.name,
        image: row.image,
        email: row.email,
        enrolledUsers: [{ mentorUsername: row.mentorUsername }],
      });

      const attendance = roster.flatMap((row) =>
        row.id && row.createdAt && row.updatedAt
          ? [
              {
                id: row.id,
                username: row.username,
                classId: input.classId,
                attendedDuration: row.attendedDuration,
                attended: row.attended,
                data: row.data,
                createdAt: row.createdAt,
                updatedAt: row.updatedAt,
                user: toUser(row),
              },
            ]
          : [],
      );
      const summary = await getRosterSummary(ctx.db, scope);
      return {
        attendance,
        present: summary.present,
        totalEnrolledStudents: summary.enrolled,
        notAttendedStudents: roster
          .filter((row) => !row.id)
          .map((row) => ({ username: row.username, user: toUser(row) })),
      };
    }),

  getAttendancePageData: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    const courses = await ctx.db.course.findMany({
      where: {
        enrolledUsers: {
          some: {
            username: currentUser.username || "",
          },
        },
        ...(currentUser.role === "INSTRUCTOR" ? {} : { isPublished: true }),
      },
      select: {
        id: true,
        title: true,
        classes: {
          select: { id: true, title: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return {
      courses,
      role: currentUser.role,
    };
  }),
});
