import { createTRPCRouter, publicProcedure } from "../trpc";

export const collegeRouter = createTRPCRouter({
  /** Whose page this is, for people who have not signed in yet. */
  atThisAddress: publicProcedure.query(async ({ ctx }) => {
    const domain = ctx.headers.get("host")?.split(":")[0]?.toLowerCase();
    if (!domain) return null;
    const found = await ctx.db.organizationDomain.findUnique({
      where: {
        domain,
        status: "ACTIVE",
        organization: { status: { notIn: ["SUSPENDED", "ARCHIVED"] } },
      },
      select: {
        organization: {
          select: { name: true, logo: true, contactEmail: true },
        },
      },
    });
    return found?.organization ?? null;
  }),
});
