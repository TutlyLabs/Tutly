import type { Prisma } from "@tutly/db/client";
import { runsCourses } from "@tutly/auth/roles";
import { dayKeyOf, startOfDay } from "@tutly/utils/engagement";

import { countWithoutAttendance } from "../lib/attendance-overview";
import { usesCode } from "../lib/coding";
import { countToMark } from "../lib/marking";
import { openWorkOf } from "../lib/open-work";
import { seenBy } from "../lib/seen-courses";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

export const menuRouter = createTRPCRouter({
  /** What waits for staff. Only instructors add attendance. */
  staff: permissionProcedure("submission", "evaluate").query(
    async ({ ctx }) => {
      const { user } = ctx.session;
      const [toMark, withoutAttendance] = await Promise.all([
        countToMark(ctx.db, user),
        runsCourses(user.role) ? countWithoutAttendance(ctx.db, user) : 0,
      ]);
      return { toMark, withoutAttendance };
    },
  ),

  /**
   * The marks that staff chose for courses. By title, because that is what
   * every list of courses has.
   */
  marks: protectedProcedure.query(({ ctx }) =>
    ctx.db.course.findMany({
      where: {
        AND: [seenBy(ctx.session.user), { image: { startsWith: "/figures/" } }],
      },
      select: { title: true, image: true },
    }),
  ),

  /** What the menu of a student shows besides its links. */
  student: protectedProcedure.query(async ({ ctx }) => {
    const { username, organizationId } = ctx.session.user;
    const course = { enrolledUsers: { some: { username } } };
    const coming = { gte: new Date() };
    const assignment: Prisma.AttachmentWhereInput = {
      attachmentType: "ASSIGNMENT",
      OR: [{ course }, { courseId: null, class: { course } }],
    };

    const [codes, enrolment, openWork, liveClass, dueDate, holiday] =
      await Promise.all([
        usesCode(ctx.db, ctx.session.user),
        ctx.db.enrolledUsers.findFirst({
          where: { username, courseId: { not: null } },
          select: { id: true },
        }),
        ctx.db.attachment.count({ where: openWorkOf(username, new Date()) }),
        ctx.db.class.findFirst({
          where: { course, classType: "LIVE", endTime: coming },
          select: { id: true },
        }),
        ctx.db.attachment.findFirst({
          where: { ...assignment, dueDate: coming },
          select: { id: true },
        }),
        ctx.db.holidays.findFirst({
          where: {
            // Stored as a moment on its last day, which counts until midnight.
            endDate: { gte: startOfDay(dayKeyOf(new Date())) },
            OR: [
              { organizationId: null, courseId: null },
              { course },
              ...(organizationId ? [{ organizationId, courseId: null }] : []),
            ],
          },
          select: { id: true },
        }),
      ]);

    return {
      openWork,
      planned: Boolean(liveClass ?? dueDate ?? holiday),
      usesCode: codes,
      hasCourse: enrolment !== null,
    };
  }),
});
