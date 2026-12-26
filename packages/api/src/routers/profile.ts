import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { Prisma } from "@tutly/db/client";
import { moduleEnabled } from "@tutly/auth/modules";

import type { HandleProblem } from "../lib/profile/handle";
import type { TRPCContext } from "../trpc";
import { withLock } from "../lib/idempotency";
import {
  audienceOf,
  isUnder18,
  PROFILE_SECTIONS,
} from "../lib/profile/audience";
import { contactInput, passOn } from "../lib/profile/contact";
import {
  HANDLE_PROBLEMS,
  handleProblem,
  MAX_PREVIOUS_HANDLES,
  normalizeHandle,
  suggestHandles,
} from "../lib/profile/handle";
import {
  getPageToPassOn,
  getProfilePreview,
  openProfile,
  takesMessages,
} from "../lib/profile/page";
import { createTRPCRouter, protectedProcedure, publicProcedure } from "../trpc";

type Reader = Pick<TRPCContext["db"], "user" | "profile">;

const handleInput = z.object({
  handle: z.string().max(100).transform(normalizeHandle),
});

/** Which of these belong to somebody else, now or earlier, or are a username. */
async function takenHandles(db: Reader, handles: string[], userId: string) {
  const [profiles, users] = await Promise.all([
    db.profile.findMany({
      where: {
        userId: { not: userId },
        OR: [
          { handle: { in: handles } },
          { previousHandles: { hasSome: handles } },
        ],
      },
      select: { handle: true, previousHandles: true },
    }),
    db.user.findMany({
      where: { username: { in: handles, mode: "insensitive" } },
      select: { username: true },
    }),
  ]);
  return new Set([
    ...profiles.flatMap((row) => [row.handle, ...row.previousHandles]),
    ...users.map((user) => user.username.toLowerCase()),
  ]);
}

const asObject = (value: unknown): Prisma.JsonObject =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Prisma.JsonObject)
    : {};

function refuse(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

export const profileRouter = createTRPCRouter({
  /** What is in force now. A birth date under 18 beats the choice. */
  settings: protectedProcedure.query(async ({ ctx }) => {
    const user = await ctx.db.user.findUniqueOrThrow({
      where: { id: ctx.session.user.id },
      select: {
        isProfilePublic: true,
        organization: { select: { modules: true } },
        profile: {
          select: {
            handle: true,
            audience: true,
            hiddenSections: true,
            dateOfBirth: true,
          },
        },
      },
    });
    const now = new Date();
    return {
      handle: user.profile?.handle ?? null,
      audience: audienceOf(user, now),
      hiddenSections: PROFILE_SECTIONS.filter((section) =>
        user.profile?.hiddenSections.includes(section),
      ),
      under18: isUnder18(user.profile?.dateOfBirth ?? null, now),
      staysInCollege: !moduleEnabled(user.organization, "public_profiles"),
    };
  }),

  preview: protectedProcedure.query(({ ctx }) => getProfilePreview(ctx)),

  /** For the share picture and the resume; `null` for a closed page. */
  toPassOn: publicProcedure
    .input(z.object({ address: z.string().max(200) }))
    .query(({ ctx, input }) => getPageToPassOn(ctx, input.address)),

  /** A visitor writes to the owner, whose address stays unknown to them. */
  contact: publicProcedure
    .input(contactInput)
    .mutation(async ({ ctx, input }) => {
      const person = (await openProfile(ctx, input.address))?.person;
      if (!person?.email || !takesMessages(person))
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "This page takes no messages.",
        });
      const { id, name, email } = person;
      await passOn(ctx, { id, name, email }, input);
    }),

  suggestHandles: protectedProcedure.query(async ({ ctx }) => {
    const { id, name, username } = ctx.session.user;
    const ideas = suggestHandles(name, username);
    const taken = await takenHandles(ctx.db, ideas, id);
    return ideas.filter((idea) => !taken.has(idea)).slice(0, 3);
  }),

  checkHandle: protectedProcedure
    .input(handleInput)
    .query(async ({ ctx, input: { handle } }) => {
      const { id, username } = ctx.session.user;
      const problem: HandleProblem | null =
        handleProblem(handle, username) ??
        ((await takenHandles(ctx.db, [handle], id)).has(handle)
          ? "TAKEN"
          : null);
      return { handle, problem, message: problem && HANDLE_PROBLEMS[problem] };
    }),

  setHandle: protectedProcedure
    .input(handleInput)
    .mutation(async ({ ctx, input: { handle } }) => {
      const { id: userId, username } = ctx.session.user;
      const problem = handleProblem(handle, username);
      if (problem) refuse(HANDLE_PROBLEMS[problem]);

      // One lock for all: no constraint covers earlier handles and usernames.
      return withLock(ctx.db, ["profile-handles"], async (tx) => {
        const [taken, current] = await Promise.all([
          takenHandles(tx, [handle], userId),
          tx.profile.findUnique({
            where: { userId },
            select: { handle: true, previousHandles: true },
          }),
        ]);
        if (taken.has(handle)) refuse(HANDLE_PROBLEMS.TAKEN);

        const previousHandles = [
          ...new Set([
            ...(current?.previousHandles ?? []),
            ...(current?.handle ? [current.handle] : []),
          ]),
        ].filter((earlier) => earlier !== handle);
        if (previousHandles.length > MAX_PREVIOUS_HANDLES)
          refuse(HANDLE_PROBLEMS.TOO_MANY_CHANGES);

        const data = { handle, previousHandles };
        await tx.profile.upsert({
          where: { userId },
          create: { userId, ...data },
          update: data,
        });
        return { handle };
      });
    }),

  setAudience: protectedProcedure
    .input(
      z.discriminatedUnion("audience", [
        z.object({ audience: z.enum(["ONLY_ME", "COLLEGE"]) }),
        z.object({
          audience: z.literal("ANYONE"),
          /** The owner's own confirmation of being 18 or older. */
          isAdult: z.literal(true),
        }),
      ]),
    )
    .mutation(async ({ ctx, input: { audience } }) => {
      const userId = ctx.session.user.id;
      if (audience === "ANYONE") {
        if (!moduleEnabled(ctx.session.user.organization, "public_profiles"))
          refuse("Your college keeps profiles inside the college");
        const profile = await ctx.db.profile.findUnique({
          where: { userId },
          select: { handle: true, dateOfBirth: true },
        });
        if (!profile?.handle) refuse("Choose your link first");
        if (isUnder18(profile.dateOfBirth, new Date()))
          refuse("You can open your profile to anyone from the age of 18");
      }

      const isProfilePublic = audience !== "ONLY_ME";
      const stored = audience === "ANYONE" ? "ANYONE" : "COLLEGE";
      await ctx.db.user.update({
        where: { id: userId },
        data: {
          isProfilePublic,
          profile: {
            upsert: {
              create: { audience: stored },
              update: { audience: stored },
            },
          },
        },
        select: { id: true },
      });
      return { audience };
    }),

  setHiddenSections: protectedProcedure
    .input(z.object({ sections: z.array(z.enum(PROFILE_SECTIONS)) }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const hiddenSections = [...new Set(input.sections)];
      await ctx.db.profile.upsert({
        where: { userId },
        create: { userId, hiddenSections },
        update: { hiddenSections },
      });
      return { hiddenSections };
    }),

  /**
   * The lines at the top of the page. They live in columns that also hold
   * other things, which stay as they are.
   */
  setIntro: protectedProcedure
    .input(
      z.object({
        headline: z.string().trim().max(120),
        branch: z.string().trim().max(80),
        academicYear: z.string().trim().max(40),
        place: z.string().trim().max(60),
        openTo: z.string().trim().max(60),
        /** Visitors can write; Tutly passes it on by email. */
        takesMessages: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const { headline, branch, academicYear, ...forMetadata } = input;
      await withLock(ctx.db, ["profile", userId], async (tx) => {
        const profile = await tx.profile.findUnique({
          where: { userId },
          select: { academicDetails: true, metadata: true },
        });
        const data = {
          headline: headline || null,
          academicDetails: {
            ...asObject(profile?.academicDetails),
            branch,
            academicYear,
          },
          metadata: { ...asObject(profile?.metadata), ...forMetadata },
        };
        await tx.profile.upsert({
          where: { userId },
          create: { userId, ...data },
          update: data,
          select: { id: true },
        });
      });
    }),
});
