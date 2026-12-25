import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { TRPCContext } from "../trpc";
import { requireCourseManageAccess, requireUser } from "../lib/authorization";
import { courseIdSchema, idSchema } from "../schemas/common";
import { createTRPCRouter, permissionProcedure } from "../trpc";

const holidaySchema = z.object({
  reason: z.string(),
  description: z.string().optional(),
  startDate: z.string().transform((str) => new Date(str)),
  endDate: z.string().transform((str) => new Date(str)),
});

/** Holidays without a college apply to every college. */
function requireOrganizationForHoliday(ctx: TRPCContext): string | null {
  const { organizationId, role } = requireUser(ctx);
  if (!organizationId && role !== "SUPER_ADMIN") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only members of a college can add its holidays",
    });
  }
  return organizationId;
}

async function requireHolidayManageAccess(ctx: TRPCContext, id: string) {
  const { organizationId, role } = requireUser(ctx);
  const holiday = await ctx.db.holidays.findUnique({
    where: { id },
    select: { id: true, organizationId: true, courseId: true },
  });
  const notFound = new TRPCError({
    code: "NOT_FOUND",
    message: "Holiday not found",
  });
  if (!holiday) throw notFound;
  if (role === "SUPER_ADMIN") return;
  if (!holiday.organizationId && !holiday.courseId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "This holiday applies to every college",
    });
  }
  if (holiday.courseId) await requireCourseManageAccess(ctx, holiday.courseId);
  else if (holiday.organizationId !== organizationId) throw notFound;
}

export const holidaysRouter = createTRPCRouter({
  addHoliday: permissionProcedure("holiday", "create")
    .input(
      holidaySchema.extend({
        /** Without a course it applies to the whole college. */
        courseId: courseIdSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = requireOrganizationForHoliday(ctx);
      if (input.courseId) await requireCourseManageAccess(ctx, input.courseId);
      return ctx.db.holidays.create({
        data: {
          reason: input.reason,
          description: input.description ?? null,
          startDate: input.startDate,
          endDate: input.endDate,
          courseId: input.courseId ?? null,
          organizationId,
        },
      });
    }),

  deleteHoliday: permissionProcedure("holiday", "delete")
    .input(z.object({ id: idSchema }))
    .mutation(async ({ ctx, input }) => {
      await requireHolidayManageAccess(ctx, input.id);
      return ctx.db.holidays.delete({ where: { id: input.id } });
    }),

  editHolidays: permissionProcedure("holiday", "update")
    .input(holidaySchema.extend({ id: idSchema }))
    .mutation(async ({ ctx, input }) => {
      await requireHolidayManageAccess(ctx, input.id);
      return ctx.db.holidays.update({
        where: { id: input.id },
        data: {
          reason: input.reason,
          description: input.description ?? null,
          startDate: input.startDate,
          endDate: input.endDate,
        },
      });
    }),
});
