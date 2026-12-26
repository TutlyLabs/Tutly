import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { countUnread, readFeed } from "../lib/notifications/feed";
import { cursorSchema, idSchema, toCursorPage } from "../schemas/common";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export const notificationsRouter = createTRPCRouter({
  /** One row for each day and thing, with all that is needed to show and act. */
  feed: protectedProcedure
    .input(
      z.object({
        unreadOnly: z.boolean().default(false),
        limit: z.number().int().min(1).max(50).default(20),
        cursor: z.object({ at: z.date(), id: idSchema }).nullish(),
      }),
    )
    .query(({ ctx, input: { cursor, ...input } }) =>
      readFeed(ctx.db, ctx.session.user, { ...input, before: cursor ?? null }),
    ),

  /** Counts the rows of the feed, not every single message. */
  unread: protectedProcedure.query(async ({ ctx }) => ({
    count: await countUnread(ctx.db, ctx.session.user.id),
  })),

  markSeen: protectedProcedure
    .input(z.object({ ids: z.array(idSchema).min(1).max(1_000) }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.notification.updateMany({
        where: {
          id: { in: input.ids },
          intendedForId: ctx.session.user.id,
          readAt: null,
        },
        data: { readAt: new Date() },
      });
    }),

  getUnreadCount: protectedProcedure.query(async ({ ctx }) => ({
    count: await ctx.db.notification.count({
      where: { intendedForId: ctx.session.user.id, readAt: null },
    }),
  })),

  list: protectedProcedure.input(cursorSchema).query(async ({ ctx, input }) => {
    const notifications = await ctx.db.notification.findMany({
      where: { intendedForId: ctx.session.user.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: {
        causedBy: { select: { id: true, name: true, username: true, image: true } },
      },
      take: input.limit + 1,
      ...(input.cursor && { cursor: { id: input.cursor }, skip: 1 }),
    });
    return toCursorPage(notifications, input.limit);
  }),

  getNotifications: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;

    const notifications = await ctx.db.notification.findMany({
      where: { intendedForId: userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: {
        causedBy: { select: { id: true, name: true, username: true, image: true } },
      },
      take: 100,
    });
    return notifications;
  }),

  toggleNotificationAsReadStatus: protectedProcedure
    .input(
      z.object({
        id: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const notification = await ctx.db.notification.findUnique({
        where: { id: input.id },
        select: { readAt: true, intendedForId: true },
      });
      // NOT_FOUND, not FORBIDDEN: someone else's notification id must not be
      // confirmed to exist.
      if (!notification || notification.intendedForId !== ctx.session.user.id) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Notification not found" });
      }

      const updatedNotification = await ctx.db.notification.update({
        where: { id: input.id },
        data: {
          readAt: notification?.readAt ? null : new Date(),
        },
      });
      return updatedNotification;
    }),

  markAllNotificationsAsRead: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id;

    await ctx.db.notification.updateMany({
      where: {
        intendedForId: userId,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });
  }),
});
