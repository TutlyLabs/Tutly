import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { moduleEnabled } from "@tutly/auth/modules";

import {
  canChangeOutcomeRules,
  requireCourseManageAccess,
  requireUser,
} from "../lib/authorization";
import { courseOutcomes } from "../lib/outcomes/read";
import { saveOutcomes, setOutcome, setRules } from "../lib/outcomes/write";
import { courseIdSchema } from "../schemas/common";
import { okSchema } from "../schemas/engagement";
import {
  courseOutcomesSchema,
  outcomeRulesSchema,
  saveOutcomesInput,
  setOutcomeInput,
} from "../schemas/outcomes";
import { createTRPCRouter, permissionProcedure } from "../trpc";

/** For those who run the course, where the college has switched it on. */
const manager = permissionProcedure("course", "update")
  .input(z.object({ courseId: courseIdSchema }))
  .use(async ({ ctx, input, next }) => {
    const user = requireUser(ctx);
    if (!moduleEnabled(ctx.session.user.organization, "course_outcomes")) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Your college does not use course outcomes.",
      });
    }
    const course = await requireCourseManageAccess(ctx, input.courseId);
    return next({
      ctx: { canChangeRules: canChangeOutcomeRules(user, course) },
    });
  });

const ok = { ok: true as const };

/** What students can do at the end of a course, counted from its tests. */
export const outcomesRouter = createTRPCRouter({
  get: manager
    .output(courseOutcomesSchema)
    .query(async ({ ctx, input: { courseId } }) => ({
      ...(await courseOutcomes(ctx.db, courseId)),
      canChangeRules: ctx.canChangeRules,
    })),

  save: manager
    .input(saveOutcomesInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await saveOutcomes(ctx.db, input);
      return ok;
    }),

  setOutcome: manager
    .input(setOutcomeInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await setOutcome(ctx.db, input);
      return ok;
    }),

  /** Every teacher reads them, only a head or an admin changes them. */
  setRules: manager
    .input(z.object({ rules: outcomeRulesSchema }))
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      if (!ctx.canChangeRules) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the head or an admin can change how it is counted.",
        });
      }
      await setRules(ctx.db, input.courseId, input.rules);
      return ok;
    }),
});
