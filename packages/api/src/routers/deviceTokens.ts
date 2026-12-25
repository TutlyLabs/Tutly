import { z } from "zod";

import { DevicePlatform } from "@tutly/db/browser";

import { createTRPCRouter, protectedProcedure } from "../trpc";

export const deviceTokensRouter = createTRPCRouter({
  register: protectedProcedure
    .input(
      z.object({
        token: z.string().min(1),
        platform: z.enum(["IOS", "ANDROID"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const platform = input.platform as DevicePlatform;

      return ctx.db.deviceToken.upsert({
        where: { token: input.token },
        update: { userId, platform, lastSeen: new Date() },
        create: { userId, platform, token: input.token },
      });
    }),

  /** On sign-out, so the phone stops showing this person's messages. */
  unregister: protectedProcedure
    .input(z.object({ token: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.deviceToken.deleteMany({
        where: { token: input.token, userId: ctx.session.user.id },
      });
    }),
});
