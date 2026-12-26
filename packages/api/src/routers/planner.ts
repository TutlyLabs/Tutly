import { z } from "zod";

import { ownerProcedure } from "../lib/owner-procedure";
import { courseWork } from "../lib/planner/course-work";
import { proveFocus } from "../lib/planner/focus";
import { sharedTracker, shareTracker, stopSharing } from "../lib/planner/share";
import { syncPlan } from "../lib/planner/sync";
import { weekCard } from "../lib/planner/week-card";
import { tellOwnRoom } from "../lib/rooms/live";
import { idSchema } from "../schemas/common";
import { okSchema } from "../schemas/engagement";
import {
  courseWorkSchema,
  sharedTrackerSchema,
  syncInputSchema,
  syncOutputSchema,
  weekCardSchema,
} from "../schemas/planner";
import { createTRPCRouter, publicProcedure } from "../trpc";

const trackerInput = z.object({ id: idSchema.max(100) });

export const plannerRouter = createTRPCRouter({
  /**
   * Sends what changed on this device and brings what changed on others. Safe
   * to repeat. Without changes it only asks.
   */
  sync: ownerProcedure
    .input(syncInputSchema)
    .output(syncOutputSchema)
    .mutation(async ({ ctx, input }) => {
      const { id } = ctx.session.user;
      const answer = await syncPlan(ctx.db, id, input);
      if (input.sessions.length > 0) await tellOwnRoom(ctx.db, id);
      return answer;
    }),

  courseWork: ownerProcedure
    .output(courseWorkSchema)
    .query(({ ctx }) => courseWork(ctx.db, ctx.session.user)),

  /** Call about once a minute while the timer runs and the page is in view. */
  focusOpen: ownerProcedure.output(okSchema).mutation(async ({ ctx }) => {
    await proveFocus(ctx.db, ctx.session.user.id);
    return { ok: true as const };
  }),

  /** Who may be named on the picture of a week. The rest is on the device. */
  weekCard: ownerProcedure
    .output(weekCardSchema)
    .query(({ ctx }) => weekCard(ctx.db, ctx.session.user.id)),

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
