import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { ModuleName } from "@tutly/auth/modules";
import { MODULE_NAMES, moduleEnabled } from "@tutly/auth/modules";

import type { TRPCContext } from "../trpc";
import { requireUser } from "../lib/authorization";
import { holidaysOfCollege } from "../lib/schedule";
import {
  createTRPCRouter,
  permissionProcedure,
  publicProcedure,
} from "../trpc";

function requireCollege(ctx: TRPCContext): string {
  const { organizationId } = requireUser(ctx);
  if (organizationId) return organizationId;
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "Your account belongs to no college",
  });
}

/** Only a picture this person has uploaded, never an address from outside. */
async function uploadedPicture(ctx: TRPCContext, fileId: string) {
  const file = await ctx.db.file.findFirst({
    where: {
      id: fileId,
      uploadedById: requireUser(ctx).id,
      fileType: "AVATAR",
      isUploaded: true,
    },
    select: { publicUrl: true },
  });
  if (file?.publicUrl) return file.publicUrl;
  throw new TRPCError({ code: "NOT_FOUND", message: "The logo is not there" });
}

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
          select: { name: true, logo: true, contactEmail: true, modules: true },
        },
      },
    });
    if (!found) return null;
    const { modules, ...college } = found.organization;
    return {
      ...college,
      hasGoogle: moduleEnabled({ modules }, "google_sign_in"),
      hasGitHub: moduleEnabled({ modules }, "github_sign_in"),
    };
  }),

  settings: permissionProcedure("college", "read").query(async ({ ctx }) => {
    const { modules, domains, ...college } =
      await ctx.db.organization.findUniqueOrThrow({
        where: { id: requireCollege(ctx) },
        select: {
          name: true,
          logo: true,
          contactEmail: true,
          certificateSigner: true,
          modules: true,
          domains: {
            where: { status: "ACTIVE" },
            select: { domain: true },
            orderBy: { createdAt: "asc" },
          },
        },
      });
    return {
      ...college,
      addresses: domains.map(({ domain }) => domain),
      modules: Object.fromEntries(
        MODULE_NAMES.map((name) => [name, moduleEnabled({ modules }, name)]),
      ) as Record<ModuleName, boolean>,
    };
  }),

  update: permissionProcedure("college", "update")
    .input(
      z.object({
        name: z.string().trim().min(2).max(80),
        contactEmail: z.string().trim().max(200).email().nullable(),
        certificateSigner: z.string().trim().min(2).max(60).nullable(),
        /** Left out: the logo stays. Null: back to the mark of Tutly. */
        logoFileId: z.string().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input: { logoFileId, ...details } }) => {
      const id = requireCollege(ctx);
      const logo = logoFileId
        ? await uploadedPicture(ctx, logoFileId)
        : logoFileId;
      await ctx.db.organization.update({
        where: { id },
        data: { ...details, logo },
      });
    }),

  holidays: permissionProcedure("college", "read").query(({ ctx }) =>
    holidaysOfCollege(ctx.db, ctx.session.user, requireCollege(ctx)),
  ),

  setModule: permissionProcedure("college", "update")
    .input(z.object({ name: z.enum(MODULE_NAMES), isOn: z.boolean() }))
    .mutation(async ({ ctx, input: { name, isOn } }) => {
      const where = { id: requireCollege(ctx) };
      await ctx.db.$transaction(
        async (tx) => {
          const { modules } = await tx.organization.findUniqueOrThrow({
            where,
            select: { modules: true },
          });
          await tx.organization.update({
            where,
            data: { modules: { ...(modules as object), [name]: isOn } },
          });
        },
        { isolationLevel: "Serializable" },
      );
    }),
});
