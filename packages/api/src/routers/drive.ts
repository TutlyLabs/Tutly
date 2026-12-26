import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { FileType } from "@tutly/db/browser";

import { idSchema, paginationSchema, toPage } from "../schemas/common";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export const driveRouter = createTRPCRouter({
  listFiles: protectedProcedure
    .input(
      paginationSchema.extend({ fileType: z.nativeEnum(FileType).optional() }),
    )
    .query(async ({ ctx, input: { fileType, page, limit } }) => {
      const own = { uploadedById: ctx.session.user.id, isArchived: false };
      const where = { ...own, fileType };
      const [items, groups] = await Promise.all([
        ctx.db.file.findMany({
          where,
          select: { id: true, name: true, fileType: true, createdAt: true },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        ctx.db.file.groupBy({
          by: ["fileType"],
          where: own,
          _count: true,
          orderBy: { fileType: "desc" },
        }),
      ]);
      const counts = groups.map((group) => ({
        fileType: group.fileType,
        count: group._count,
      }));
      const total = counts
        .filter((group) => !fileType || group.fileType === fileType)
        .reduce((sum, { count }) => sum + count, 0);
      return { ...toPage(items, total, { page, limit }), counts };
    }),

  /** Takes back a deletion of one's own. */
  restoreFile: protectedProcedure
    .input(z.object({ fileId: idSchema }))
    .mutation(async ({ ctx, input }) => {
      const { id } = ctx.session.user;
      const { count } = await ctx.db.file.updateMany({
        where: { id: input.fileId, uploadedById: id, archivedById: id },
        data: {
          isArchived: false,
          archivedById: null,
          archiveReason: null,
          archivedAt: null,
        },
      });
      if (count === 0) {
        throw new TRPCError({ code: "NOT_FOUND", message: "File not found" });
      }
      return { id: input.fileId };
    }),

  /** Kept for installed apps; new clients use `listFiles`. */
  getUserFiles: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    return ctx.db.file.findMany({
      where: {
        uploadedById: currentUser.id,
        isArchived: false,
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }),
});
