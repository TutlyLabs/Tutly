import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { courseWork } from "../lib/planner/course-work";
import { sharedTracker, shareTracker, stopSharing } from "../lib/planner/share";
import { syncPlan } from "../lib/planner/sync";
import { idSchema } from "../schemas/common";
import { okSchema } from "../schemas/engagement";
import {
  courseWorkSchema,
  sharedTrackerSchema,
  syncInputSchema,
  syncOutputSchema,
} from "../schemas/planner";
import { createTRPCRouter, protectedProcedure, publicProcedure } from "../trpc";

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

const trackerInput = z.object({ id: idSchema.max(100) });

export const plannerRouter = createTRPCRouter({
  /**
   * Sends what changed on this device and brings what changed on others. Safe
   * to repeat. Without changes it only asks.
   */
  sync: ownerProcedure
    .input(syncInputSchema)
    .output(syncOutputSchema)
    .mutation(({ ctx, input }) => syncPlan(ctx.db, ctx.session.user.id, input)),

  courseWork: ownerProcedure
    .output(courseWorkSchema)
    .query(({ ctx }) => courseWork(ctx.db, ctx.session.user)),

  /** Makes a link to the list of a tracker, or gives the one there is. */
  share: ownerProcedure
    .input(trackerInput)
    .output(z.object({ key: z.string() }))
    .mutation(({ ctx, input }) =>
      shareTracker(ctx.db, ctx.session.user.id, input.id),
    ),

  stopSharing: ownerProcedure
    .input(trackerInput)
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await stopSharing(ctx.db, ctx.session.user.id, input.id);
      return { ok: true as const };
    }),

  /** For everybody who has the link, also without an account. */
  shared: publicProcedure
    .input(z.object({ key: z.string().min(1).max(80) }))
    .output(sharedTrackerSchema)
    .query(({ ctx, input }) => sharedTracker(ctx.db, input.key)),
});
