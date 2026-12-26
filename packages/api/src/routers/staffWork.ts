import { z } from "zod";

import { requireCourseReadAccess } from "../lib/authorization";
import { staffWorkOf, staffWorkOverview } from "../lib/staff-work/list";
import {
  staffWorkOfSchema,
  staffWorkOverviewSchema,
  staffWorkRowSchema,
} from "../schemas/staff-work";
import { createTRPCRouter, permissionProcedure } from "../trpc";

/** Mentors see their own students, instructors everyone in their courses. */
const staff = permissionProcedure("submission", "evaluate");

export const staffWorkRouter = createTRPCRouter({
  overview: staff
    .output(staffWorkOverviewSchema)
    .query(({ ctx }) => staffWorkOverview(ctx.db, ctx.session.user)),

  /** For courses that are over: the overview only counts what is in them. */
  of: staff
    .input(staffWorkOfSchema)
    .output(z.array(staffWorkRowSchema))
    .query(async ({ ctx, input: { courseIds } }) => {
      for (const id of courseIds) await requireCourseReadAccess(ctx, id);
      return staffWorkOf(ctx.db, ctx.session.user, courseIds);
    }),
});
