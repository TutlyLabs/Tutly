import { createTRPCRouter, protectedProcedure } from "../trpc";

export const menuRouter = createTRPCRouter({
  /** What the menu of a student shows besides its links. */
  student: protectedProcedure.query(async ({ ctx }) => {
    const { username, organizationId } = ctx.session.user;
    const course = { enrolledUsers: { some: { username } } };
    const coming = { gte: new Date() };

    const [openWork, liveClass, dueDate, holiday] = await Promise.all([
      ctx.db.attachment.count({
        where: {
          attachmentType: "ASSIGNMENT",
          course,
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
        where: { course, attachmentType: "ASSIGNMENT", dueDate: coming },
        select: { id: true },
      }),
      ctx.db.holidays.findFirst({
        where: {
          endDate: coming,
          OR: [
            { organizationId: null, courseId: null },
            { course },
            ...(organizationId ? [{ organizationId, courseId: null }] : []),
          ],
        },
        select: { id: true },
      }),
    ]);

    return { openWork, planned: Boolean(liveClass ?? dueDate ?? holiday) };
  }),
});
