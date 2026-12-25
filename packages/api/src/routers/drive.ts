import { z } from "zod";

import { FileType } from "@tutly/db/browser";

import { paginationSchema, toPage } from "../schemas/common";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export const driveRouter = createTRPCRouter({
  listFiles: protectedProcedure
    .input(
      paginationSchema.extend({ fileType: z.nativeEnum(FileType).optional() }),
    )
    .query(async ({ ctx, input: { fileType, page, limit } }) => {
      const where = {
        uploadedById: ctx.session.user.id,
        isArchived: false,
        fileType,
      };
      const [items, total] = await Promise.all([
        ctx.db.file.findMany({
          where,
          select: { id: true, name: true, fileType: true, createdAt: true },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        ctx.db.file.count({ where }),
      ]);
      return toPage(items, total, { page, limit });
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
