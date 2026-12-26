import { z } from "zod";

import { BookMarkCategory } from "@tutly/db/browser";

import {
  requireRecordOwner,
  requireUserInOrganization,
} from "../lib/authorization";
import { placesOf } from "../lib/saved-places";
import { paginationSchema, toPage } from "../schemas/common";
import { createTRPCRouter, permissionProcedure } from "../trpc";

export const bookmarksRouter = createTRPCRouter({
  toggleBookmark: permissionProcedure("bookmark", "toggle")
    .input(
      z.object({
        category: z.nativeEnum(BookMarkCategory),
        objectId: z.string(),
        causedObjects: z.record(z.string(), z.string()).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;

      const existingBookmark = await ctx.db.bookMarks.findFirst({
        where: {
          category: input.category,
          objectId: input.objectId,
          userId: currentUser.id,
        },
      });

      if (existingBookmark) {
        await ctx.db.bookMarks.delete({
          where: {
            id: existingBookmark.id,
          },
        });
        return { bookmarked: false };
      }

      await ctx.db.bookMarks.create({
        data: {
          category: input.category,
          objectId: input.objectId,
          userId: currentUser.id,
          causedObjects: input.causedObjects,
        },
      });

      return { bookmarked: true };
    }),

  getBookmark: permissionProcedure("bookmark", "read")
    .input(
      z.object({
        userId: z.string(),
        objectId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      // A bookmark is private to its owner; staff may read one in their own org.
      if (input.userId !== ctx.session.user.id) {
        await requireUserInOrganization(ctx, input.userId);
      }
      requireRecordOwner(ctx, { userId: input.userId }, { allowStaff: true });

      return ctx.db.bookMarks.findFirst({
        where: {
          userId: input.userId,
          objectId: input.objectId,
        },
      });
    }),

  listBookmarks: permissionProcedure("bookmark", "list")
    .input(
      paginationSchema.extend({
        category: z.nativeEnum(BookMarkCategory).optional(),
      }),
    )
    .query(async ({ ctx, input: { category, page, limit } }) => {
      const own = { userId: ctx.session.user.id };
      const [items, groups] = await Promise.all([
        ctx.db.bookMarks.findMany({
          where: { ...own, category },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        ctx.db.bookMarks.groupBy({
          by: ["category"],
          where: own,
          _count: true,
          orderBy: { category: "asc" },
        }),
      ]);
      const total = groups
        .filter((group) => !category || group.category === category)
        .reduce((sum, group) => sum + group._count, 0);
      const places = await placesOf(ctx.db, ctx.session.user, items);
      const named = items.map((bookmark) => ({
        ...bookmark,
        /** `null` when it is gone, or not open to the user any more. */
        place: places.get(bookmark.objectId) ?? null,
      }));
      return {
        ...toPage(named, total, { page, limit }),
        counts: groups.map(({ category: of, _count }) => ({
          category: of,
          count: _count,
        })),
        saved: groups.reduce((sum, group) => sum + group._count, 0),
        categories: groups.map((group) => group.category),
      };
    }),

  /** Kept for installed apps; new clients use `listBookmarks`. */
  getUserBookmarks: permissionProcedure("bookmark", "list").query(
    async ({ ctx }) => {
      return ctx.db.bookMarks.findMany({
        where: {
          userId: ctx.session.user.id,
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
    },
  ),
});
