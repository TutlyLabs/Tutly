import { z } from "zod";

import {
  requireAssignmentReadAccess,
  requireCourseReadAccess,
} from "../lib/authorization";
import { staffWorkOf, staffWorkOverview } from "../lib/staff-work/list";
import {
  missingWork,
  staffWorkPage,
  workFailures,
} from "../lib/staff-work/one";
import { assignmentIdSchema } from "../schemas/common";
import {
  failuresInputSchema,
  failuresSchema,
  missingWorkInputSchema,
  missingWorkSchema,
  staffWorkOfSchema,
  staffWorkOverviewSchema,
  staffWorkPageSchema,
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

  one: staff
    .input(z.object({ assignmentId: assignmentIdSchema }))
    .output(staffWorkPageSchema)
    .query(async ({ ctx, input: { assignmentId } }) => {
      await requireAssignmentReadAccess(ctx, assignmentId);
      return staffWorkPage(ctx.db, ctx.session.user, assignmentId);
    }),

  missing: staff
    .input(missingWorkInputSchema)
    .output(missingWorkSchema)
    .query(async ({ ctx, input }) => {
      await requireAssignmentReadAccess(ctx, input.assignmentId);
      return missingWork(ctx.db, ctx.session.user, input);
    }),

  /** Why a test fails, from the last run of each student. */
  failures: staff
    .input(failuresInputSchema)
    .output(failuresSchema)
    .query(async ({ ctx, input: { assignmentId, test } }) => {
      await requireAssignmentReadAccess(ctx, assignmentId);
      return workFailures(ctx.db, ctx.session.user, assignmentId, test);
    }),
});
