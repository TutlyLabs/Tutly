import { z } from "zod";

import type { Prisma } from "@tutly/db/client";
import { worksWithStudents } from "@tutly/auth/roles";

import { isStaff } from "../lib/authorization";
import { scheduleIn } from "../lib/schedule";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

const HOUR = 60 * 60 * 1000;
/** Used when a class has no end time. */
const DEFAULT_CLASS_LENGTH = 2 * HOUR;
/** Finds classes that started before the range but are still running in it. */
const LONGEST_CLASS = 24 * HOUR;

const rangeSchema = z
  .object({ from: z.date(), to: z.date() })
  .refine(({ from, to }) => from < to, "The range must end after it starts");

const oldestFirst = [
  { createdAt: "asc" },
  { id: "asc" },
] satisfies Prisma.ClassOrderByWithRelationInput[];

export const scheduleRouter = createTRPCRouter({
  /** Classes, due dates and holidays of the viewer in some days. */
  between: permissionProcedure("schedule", "list")
    .input(rangeSchema)
    .query(({ ctx, input }) => scheduleIn(ctx.db, ctx.session.user, input)),

  /**
   * Events marked `allDay` belong to the day of their dates in the viewer's
   * time zone, which only the client knows. Installed apps send no range.
   */
  getScheduleData: protectedProcedure
    .input(rangeSchema.optional())
    .query(async ({ ctx, input: range }) => {
      const currentUser = ctx.session.user;
      const { organizationId } = currentUser;
      const inCourses = {
        course: { enrolledUsers: { some: { username: currentUser.username } } },
      };

      const [classes, assignments, holidays] = await Promise.all([
        ctx.db.class.findMany({
          where: {
            ...inCourses,
            ...(range && {
              OR: [
                {
                  startTime: null,
                  createdAt: {
                    gte: new Date(range.from.getTime() - DEFAULT_CLASS_LENGTH),
                    lt: range.to,
                  },
                },
                {
                  startTime: {
                    gte: new Date(range.from.getTime() - LONGEST_CLASS),
                    lt: range.to,
                  },
                },
              ],
            }),
          },
          select: {
            id: true,
            title: true,
            courseId: true,
            createdAt: true,
            startTime: true,
            endTime: true,
          },
          orderBy: oldestFirst,
        }),
        ctx.db.attachment.findMany({
          where: {
            attachmentType: "ASSIGNMENT",
            OR: [inCourses, { class: inCourses }],
            ...(range && { createdAt: { gte: range.from, lt: range.to } }),
          },
          select: { id: true, title: true, createdAt: true },
          orderBy: oldestFirst,
        }),
        ctx.db.holidays.findMany({
          where: {
            OR: [
              { organizationId: null, courseId: null },
              inCourses,
              ...(organizationId
                ? [
                    isStaff(currentUser)
                      ? { organizationId }
                      : { organizationId, courseId: null },
                  ]
                : []),
            ],
          },
          orderBy: [{ startDate: "asc" }, { id: "asc" }],
        }),
      ]);

      const assignmentEvents = assignments.map(({ id, title, createdAt }) => ({
        type: "Assignment",
        name: title,
        description: `Assignment added on ${createdAt.toLocaleString()}`,
        startDate: createdAt,
        endDate: createdAt,
        allDay: true,
        link: `/assignments/detail?id=${id}`,
      }));

      const classEvents = classes.map((row) => {
        const startDate = row.startTime ?? row.createdAt;
        return {
          type: "Class",
          name: row.title,
          description: `Session starts at ${startDate.toLocaleString()}`,
          startDate,
          endDate:
            row.endTime && row.endTime > startDate
              ? row.endTime
              : new Date(startDate.getTime() + DEFAULT_CLASS_LENGTH),
          allDay: false,
          link: `/courses/class?id=${row.courseId}&classId=${row.id}`,
        };
      });

      const holidayEvents = holidays
        .filter(
          ({ startDate, endDate }) =>
            !range || (startDate < range.to && endDate >= range.from),
        )
        .map((holiday) => ({
          type: "Holiday",
          name: holiday.reason,
          description: holiday.description ?? "Observed holiday",
          startDate: holiday.startDate,
          endDate: holiday.endDate,
          allDay: true,
          link: "/schedule",
        }));

      return {
        events: [...assignmentEvents, ...classEvents, ...holidayEvents],
        isAuthorized: worksWithStudents(currentUser.role),
        holidays,
      };
    }),
});
