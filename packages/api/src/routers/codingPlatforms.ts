import { z } from "zod";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";
import { Prisma } from "@tutly/db/client";

import type { PlatformScores } from "../lib/coding-platforms";
import { organizationUserFilter } from "../lib/authorization";
import {
  getPlatformScores,
  validatePlatformHandles,
} from "../lib/coding-platforms";
import { paginationSchema, toPage } from "../schemas/common";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const CODING_PLATFORMS = [
  "leetcode",
  "codeforces",
  "codechef",
  "hackerrank",
  "interviewbit",
] as const;

export interface CodingProfile {
  user: {
    id: string;
    name: string;
    username: string;
    image: string | null;
    role: Role;
  };
  handles: Record<string, string>;
}

/** Whose profiles the viewer may see, as a condition on `u`. */
function visibleProfiles(viewer: SessionUser) {
  const scope = viewer.organizationId
    ? Prisma.sql`u."organizationId" = ${viewer.organizationId}`
    : Prisma.sql`u.id = ${viewer.id}`;
  if (viewer.role === "INSTRUCTOR" || viewer.role === "ADMIN") return scope;

  const related =
    viewer.role === "MENTOR"
      ? Prisma.sql`select e.username from "EnrolledUsers" e
          where e."mentorUsername" = ${viewer.username}`
      : viewer.role === "STUDENT"
        ? Prisma.sql`select peer.username
            from "EnrolledUsers" mine
            join "EnrolledUsers" peer on peer."courseId" = mine."courseId"
              and peer."mentorUsername" = mine."mentorUsername"
            where mine.username = ${viewer.username}
            union
            select mine."mentorUsername" from "EnrolledUsers" mine
            where mine.username = ${viewer.username}
              and mine."mentorUsername" is not null`
        : Prisma.sql`select null::text where false`;
  return Prisma.sql`${scope} and u."isProfilePublic"
    and (u.username = ${viewer.username} or u.username in (${related}))`;
}

export const codingPlatformsRouter = createTRPCRouter({
  /** Profiles with at least one handle, those with the most handles first. */
  listCodingProfiles: protectedProcedure
    .input(
      paginationSchema.extend({
        search: z.string().trim().max(100).optional(),
      }),
    )
    .query(async ({ ctx, input: { search, page, limit } }) => {
      const profiles = Prisma.sql`
        profiles as (
          select u.id, u.name, u.username, u.image, u.role, h.handles,
            (select count(*) from jsonb_object_keys(h.handles))::int as configured
          from "Profile" p
          join "User" u on u.id = p."userId"
          cross join lateral (
            select coalesce(jsonb_object_agg(key, value), '{}') as handles
            from jsonb_each_text(
              case jsonb_typeof(p."professionalProfiles"::jsonb)
                when 'object' then p."professionalProfiles"::jsonb else '{}' end
            )
            where value <> '' and key in (${Prisma.join([...CODING_PLATFORMS])})
          ) h
          where ${visibleProfiles(ctx.session.user)}
        ),
        listed as (
          select * from profiles where configured > 0 and ${
            search
              ? Prisma.sql`(
                  strpos(lower(name), lower(${search})) > 0
                  or strpos(lower(username), lower(${search})) > 0
                )`
              : Prisma.sql`true`
          }
        )`;
      const [rows, [count]] = await Promise.all([
        ctx.db.$queryRaw<
          Array<CodingProfile["user"] & Pick<CodingProfile, "handles">>
        >`
          with ${profiles}
          select id, name, username, image, role, handles from listed
          order by configured desc, username
          limit ${limit} offset ${(page - 1) * limit}`,
        ctx.db.$queryRaw<Array<{ total: number }>>`
          with ${profiles} select count(*)::int as total from listed`,
      ]);
      return toPage(
        rows.map(({ handles, ...user }): CodingProfile => ({ user, handles })),
        count?.total ?? 0,
        { page, limit },
      );
    }),

  /** Kept for installed apps; new clients use `listCodingProfiles`. */
  // Coding profiles scoped to the viewer's cohort:
  //   STUDENT  → other students sharing their mentor in any course they're in, + their mentors, + themselves
  //   MENTOR   → their mentees + themselves
  //   ADMIN / INSTRUCTOR → everyone in the org
  // Non-privileged viewers also respect the target user's `isProfilePublic` flag.
  getOrgCodingProfiles: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;
    const isPrivileged =
      currentUser.role === "INSTRUCTOR" || currentUser.role === "ADMIN";

    // Resolve the set of usernames this viewer is allowed to see.
    let allowedUsernames: Set<string> | null = null; // null = no restriction

    if (!isPrivileged) {
      const allowed = new Set<string>([currentUser.username]);

      if (currentUser.role === "MENTOR") {
        const mentees = await ctx.db.enrolledUsers.findMany({
          where: { mentorUsername: currentUser.username },
          select: { username: true },
        });
        for (const m of mentees) allowed.add(m.username);
      } else if (currentUser.role === "STUDENT") {
        const myEnrollments = await ctx.db.enrolledUsers.findMany({
          where: { username: currentUser.username },
          select: { courseId: true, mentorUsername: true },
        });
        const cohortKeys = myEnrollments
          .filter((e) => e.courseId && e.mentorUsername)
          .map((e) => ({
            courseId: e.courseId!,
            mentorUsername: e.mentorUsername!,
          }));
        for (const e of myEnrollments) {
          if (e.mentorUsername) allowed.add(e.mentorUsername);
        }
        if (cohortKeys.length > 0) {
          const cohortPeers = await ctx.db.enrolledUsers.findMany({
            where: { OR: cohortKeys },
            select: { username: true },
          });
          for (const p of cohortPeers) allowed.add(p.username);
        }
      }

      allowedUsernames = allowed;
    }

    const profiles = await ctx.db.profile.findMany({
      where: {
        user: {
          AND: [organizationUserFilter(currentUser)],
          ...(allowedUsernames
            ? { username: { in: Array.from(allowedUsernames) } }
            : {}),
          ...(isPrivileged ? {} : { isProfilePublic: true }),
        },
      },
      select: {
        userId: true,
        professionalProfiles: true,
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
            role: true,
          },
        },
      },
    });

    return profiles
      .map((p) => {
        const handles =
          (p.professionalProfiles as Record<string, string> | null) ?? {};
        const configured = CODING_PLATFORMS.filter((pl) => !!handles[pl]);
        if (configured.length === 0) return null;
        return {
          user: p.user,
          handles: Object.fromEntries(
            configured.map((pl) => [pl, handles[pl]]),
          ) as Record<string, string>,
          configuredCount: configured.length,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b!.configuredCount - a!.configuredCount) as Array<{
      user: {
        id: string;
        name: string | null;
        username: string;
        image: string | null;
        role: string;
      };
      handles: Record<string, string>;
      configuredCount: number;
    }>;
  }),

  validatePlatformHandles: protectedProcedure
    .input(
      z.object({
        handles: z.record(z.string(), z.string()),
      }),
    )
    .mutation(async ({ input }) => {
      return await validatePlatformHandles(input.handles);
    }),

  getPlatformScores: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    const profile = await ctx.db.profile.findUnique({
      where: {
        userId: currentUser.id,
      },
    });

    const professionalProfiles = profile?.professionalProfiles as
      | Record<string, string>
      | undefined;

    if (!professionalProfiles) {
      const emptyPlatformScores: PlatformScores = {
        totalScore: 0,
        percentages: {},
        codechef: null,
        leetcode: null,
        codeforces: null,
        hackerrank: null,
        interviewbit: null,
      };
      return emptyPlatformScores;
    }

    const { codechef, leetcode, codeforces, hackerrank, interviewbit } =
      professionalProfiles;

    const platformHandles = Object.fromEntries(
      Object.entries({
        codechef,
        leetcode,
        codeforces,
        hackerrank,
        interviewbit,
      }).filter(([, value]) => value !== ""),
    ) as Record<string, string>;

    return await getPlatformScores(platformHandles);
  }),
});
