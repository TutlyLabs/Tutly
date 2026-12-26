import { TRPCError } from "@trpc/server";

import { courseWork } from "../lib/planner/course-work";
import { syncTodos } from "../lib/planner/sync";
import {
  courseWorkSchema,
  syncInputSchema,
  syncOutputSchema,
} from "../schemas/planner";
import { createTRPCRouter, protectedProcedure } from "../trpc";

/**
 * What a person plans is only for themselves: not for an admin who is signed in
 * as them, and not for programs with a key.
 */
const ownerProcedure = protectedProcedure.use(({ ctx, next }) => {
  const { impersonatedBy } = (ctx.session.session ?? {}) as {
    impersonatedBy?: string | null;
  };
  if (impersonatedBy || ctx.authMethod !== "session") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only the owner of the account can see this",
    });
  }
  return next();
});

export const plannerRouter = createTRPCRouter({
  /**
   * Sends what changed on this device and brings what changed on others. Safe
   * to repeat. An empty list of changes only asks.
   */
  sync: ownerProcedure
    .input(syncInputSchema)
    .output(syncOutputSchema)
    .mutation(({ ctx, input }) =>
      syncTodos(ctx.db, ctx.session.user.id, input),
    ),

  courseWork: ownerProcedure
    .output(courseWorkSchema)
    .query(({ ctx }) => courseWork(ctx.db, ctx.session.user)),
});
