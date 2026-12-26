import { TRPCError } from "@trpc/server";

import { protectedProcedure } from "../trpc";

/**
 * What a person makes for themselves is only for them: not for an admin who is
 * signed in as them, and not for programs with a key.
 */
export const ownerProcedure = protectedProcedure.use(({ ctx, next }) => {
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
