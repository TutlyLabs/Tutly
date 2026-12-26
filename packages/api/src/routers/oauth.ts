import { z } from "zod";

import { requireOwnSession } from "../lib/authorization";
import { createTRPCRouter, protectedProcedure } from "../trpc";
import { db } from "@tutly/db";

function maskToken(token: string | null | undefined): string | null {
  if (!token) return null;
  if (token.length > 6) return "*".repeat(25) + token.slice(-3);
  return "*".repeat(token.length);
}

export const oauthRouter = createTRPCRouter({
  getAccounts: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    const accounts = await db.account.findMany({
      where: {
        userId,
        providerId: { in: ["codesandbox", "github", "google", "zoom", "gemini"] },
      },
    });

    const byProvider = (id: string) => {
      const acc = accounts.find((a) => a.providerId === id);
      if (!acc) return undefined;
      const isTypedKey = id === "codesandbox" || id === "gemini";
      return {
        ...acc,
        accessToken: isTypedKey ? maskToken(acc.accessToken) : null,
        refreshToken: null,
        idToken: null,
        password: null,
      };
    };

    return {
      sandbox: byProvider("codesandbox"),
      github: byProvider("github"),
      google: byProvider("google"),
      zoom: byProvider("zoom"),
      gemini: byProvider("gemini"),
    };
  }),

  /** Other programs that may use Tutly in the name of this person. */
  programs: protectedProcedure.query(async ({ ctx }) => {
    const consents = await ctx.db.oauthUserConsent.findMany({
      where: { userId: ctx.session.user.id },
      select: {
        clientId: true,
        createdAt: true,
        oauthclient: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return consents.map(({ oauthclient, ...consent }) => ({
      ...consent,
      name: oauthclient.name,
    }));
  }),

  /** Takes the permission back, and everything the program got with it. */
  removeProgram: protectedProcedure
    .input(z.object({ clientId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { id: userId } = requireOwnSession(ctx);
      const where = { clientId: input.clientId, userId };
      await ctx.db.$transaction([
        ctx.db.oauthUserConsent.deleteMany({ where }),
        ctx.db.oauthOpaqueAccessToken.deleteMany({ where }),
        ctx.db.oauthRefreshToken.deleteMany({ where }),
      ]);
    }),

  getFlagPayload: protectedProcedure
    .input(z.object({ key: z.string() }))
    .query(async ({ input }) => {
      const flag = await db.featureFlag.findUnique({
        where: { key: input.key },
        select: { payload: true },
      });
      return (flag?.payload as Record<string, boolean> | null) ?? null;
    }),
});
