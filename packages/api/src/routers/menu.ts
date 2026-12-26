import type { Prisma } from "@tutly/db/client";
import { dayKeyOf, startOfDay } from "@tutly/utils/engagement";

import { countWithoutAttendance } from "../lib/attendance-overview";
import { usesCode } from "../lib/coding";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

export const menuRouter = createTRPCRouter({
  /** What waits for an instructor. Mentors add no attendance. */
  staff: permissionProcedure("attendance", "create").query(async ({ ctx }) => ({
    withoutAttendance: await countWithoutAttendance(ctx.db, ctx.session.user),
  })),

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
