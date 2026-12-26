import type { Prisma } from "@tutly/db/client";
import { dayKeyOf, startOfDay } from "@tutly/utils/engagement";

import { countWithoutAttendance } from "../lib/attendance-overview";
import { usesCode } from "../lib/coding";
import { countToMark } from "../lib/marking";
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
        user.role === "INSTRUCTOR" ? countWithoutAttendance(ctx.db, user) : 0,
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

    // Like the page itself: a course that is over leaves nothing to do.
    const isRunning = { OR: [{ endDate: null }, { endDate: coming }] };
    const running: Prisma.CourseWhereInput = {
      isPublished: true,
      ...isRunning,
      enrolledUsers: { some: { username, ...isRunning } },
    };

    const [codes, openWork, liveClass, dueDate, holiday] = await Promise.all([
      usesCode(ctx.db, ctx.session.user),
      ctx.db.attachment.count({
        where: {
          attachmentType: "ASSIGNMENT",
          OR: [
            { course: running },
            { courseId: null, class: { course: running } },
          ],
          submissions: {
            none: { enrolledUser: { username }, status: "SUBMITTED" },
          },
        },
      }),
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
    };
  }),
});
