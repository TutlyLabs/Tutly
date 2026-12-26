import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { Db } from "@tutly/db";
import type { Prisma, Role } from "@tutly/db/browser";
import { hashPassword, verifyPassword } from "@tutly/auth/password";
import { createLogger } from "@tutly/logger";

import type { AuthedSessionContext } from "../trpc";
import {
  requireCourseReadAccess,
  requireOwnSession,
} from "../lib/authorization";
import { getProfilePage } from "../lib/profile/page";
import {
  assertCanManageAccount,
  claimIdentities,
  deleteUnusedAccount,
  requireManageableUser,
  saveCredentialPassword,
  setTemporaryPassword,
  storingIdentity,
  userTableFilters,
  userTableSort,
} from "../lib/user-management";
import {
  createTRPCRouter,
  mentorProcedure,
  protectedProcedure,
  publicProcedure,
  staffProcedure,
} from "../trpc";

/** Roles a caller may hand out. Only a SUPER_ADMIN can mint admin-tier accounts. */
const assignableRoleSchema = z.enum([
  "STUDENT",
  "MENTOR",
  "INSTRUCTOR",
  "ADMIN",
  "SUPER_ADMIN",
]);

function assertCanAssignRole(actorRole: string, requested: string) {
  if (
    (requested === "ADMIN" || requested === "SUPER_ADMIN") &&
    actorRole !== "SUPER_ADMIN"
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You cannot assign this role",
    });
  }
}

const newPasswordSchema = z.string().min(8).max(128);

// Safe user schema - only expose non-sensitive fields
const safeUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string(),
  email: z.string().nullable(),
  role: z.string(),
  image: z.string().nullable(),
  mobile: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
  isEmailVerified: z.boolean(),
  isProfilePublic: z.boolean(),
});

const oldestEnrolment = [{ createdAt: "asc" as const }, { id: "asc" as const }];

function matchesPerson(search: string | undefined) {
  if (!search) return {};
  const contains = { contains: search, mode: "insensitive" as const };
  return {
    OR: [{ name: contains }, { username: contains }, { email: contains }],
  };
}

/** Turns the activity page's `lastSeen:operator:hours` filters into dates. */
function lastSeenFilters(filters: string[] = []) {
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
  return filters.flatMap((filter) => {
    const [, operator, value] = filter.split(":");
    const hours = Number(value);
    if (operator === "online") return { lastSeen: { gte: onlineSince() } };
    if (operator === "never_seen") return { lastSeen: null };
    if (!Number.isFinite(hours) || hours <= 0) return [];
    if (operator === "seen_within_hours") {
      return { lastSeen: { gte: hoursAgo(hours) } };
    }
    if (operator === "seen_before_hours") {
      return { lastSeen: { lt: hoursAgo(hours) } };
    }
    return [];
  });
}

const onlineSince = () => new Date(Date.now() - 2 * 60 * 1000);

const logger = createLogger("api:users");

/** Signs the person out everywhere but here. */
async function endOtherSessions({
  db,
  session,
}: {
  db: Db;
  session: AuthedSessionContext;
}) {
  const here = session.session?.id;
  await db.session.deleteMany({
    where: { userId: session.user.id, ...(here && { id: { not: here } }) },
  });
}

export const usersRouter = createTRPCRouter({
  hasCredentialAccount: protectedProcedure.query(async ({ ctx }) => {
    const account = await ctx.db.account.findFirst({
      where: { userId: ctx.session.user.id, providerId: "credential" },
      select: { id: true },
    });
    return Boolean(account);
  }),

  // Returns every student's email in the course, so it is mentor-and-above only.
  getAllEnrolledUsers: mentorProcedure
    .input(
      z.object({
        courseId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      if (!currentUser.organization) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Organization not found",
        });
      }
      await requireCourseReadAccess(ctx, input.courseId);
      const enrolledUsers = await ctx.db.user.findMany({
        where: {
          role: "STUDENT",
          organizationId: currentUser.organization.id,
          enrolledUsers: {
            some: {
              courseId: input.courseId,
            },
          },
        },
        select: {
          id: true,
          image: true,
          username: true,
          name: true,
          email: true,
        },
        orderBy: { username: "asc" },
      });

      return enrolledUsers;
    }),

  updateUserProfile: protectedProcedure
    .input(
      z.object({
        profile: z
          .object({
            mobile: z.string(),
            whatsapp: z.string(),
            gender: z.string(),
            tshirtSize: z.string(),
            secondaryEmail: z.string(),
            dateOfBirth: z
              .union([z.date(), z.string()])
              .transform((val) =>
                typeof val === "string" ? new Date(val) : val,
              )
              .nullable(),
            hobbies: z.array(z.string()),
            aboutMe: z.string(),
            socialLinks: z.record(z.string(), z.string()),
            professionalProfiles: z.record(z.string(), z.string()),
            academicDetails: z.record(z.string(), z.string()),
            experiences: z.array(z.record(z.string(), z.any())),
            address: z.record(z.string(), z.string()),
            documents: z.record(z.string(), z.string()),
            metadata: z.record(z.string(), z.any()),
          })
          .partial(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;

      const defaultValues = {
        userId: currentUser.id,
        mobile: null,
        whatsapp: null,
        gender: null,
        tshirtSize: null,
        secondaryEmail: null,
        dateOfBirth: null,
        hobbies: [],
        aboutMe: null,
        socialLinks: {},
        professionalProfiles: {},
        academicDetails: {},
        experiences: [],
        address: {},
        documents: {},
      };

      const createData = {
        ...defaultValues,
        ...Object.fromEntries(
          Object.entries(input.profile).map(([key, value]) => [
            key,
            value ?? defaultValues[key as keyof typeof defaultValues],
          ]),
        ),
      };

      const updateData = Object.fromEntries(
        Object.entries(input.profile).map(([key, value]) => [key, value]),
      );

      const updatedProfile = await ctx.db.profile.upsert({
        where: { userId: currentUser.id },
        create: createData,
        update: updateData,
      });

      return updatedProfile;
    }),

  updateUserAvatar: protectedProcedure
    .input(
      z.object({
        avatar: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;

      const updatedProfile = await ctx.db.user.update({
        where: { id: currentUser.id },
        data: { image: input.avatar },
      });

      return updatedProfile;
    }),

  createUser: staffProcedure
    .input(
      z.object({
        name: z.string(),
        username: z.string(),
        email: z.string(),
        password: z.string().min(6).max(128).optional(),
        role: assignableRoleSchema,
      }),
    )
    .output(safeUserSchema.extend({ oneTimePassword: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      assertCanAssignRole(ctx.session.user.role, input.role);
      if (!ctx.session.user.organization) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Organization not found",
        });
      }

      const [username] = await claimIdentities(ctx.db, [input]);

      const creation = ctx.db.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            name: input.name,
            username: username!,
            email: input.email,
            role: input.role as Role,
            organization: {
              connect: { id: ctx.session.user.organization?.id },
            },
          },
        });

        // No password given: mint a temporary one and show it once. The plain
        // text is returned here and never stored by us.
        let oneTimePassword: string | undefined;
        if (input.password) {
          await saveCredentialPassword(
            tx,
            createdUser.id,
            await hashPassword(input.password),
          );
        } else {
          oneTimePassword = await setTemporaryPassword(tx, createdUser.id);
        }

        return {
          ...createdUser,
          ...(oneTimePassword ? { oneTimePassword } : {}),
        };
      });
      return storingIdentity(creation);
    }),

  updateUser: staffProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string(),
        username: z.string(),
        email: z.string(),
        role: assignableRoleSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      assertCanAssignRole(ctx.session.user.role, input.role);
      await requireManageableUser(ctx, input.id);
      const [username] = await claimIdentities(ctx.db, [input]);

      return storingIdentity(
        ctx.db.user.update({
          where: { id: input.id },
          data: {
            name: input.name,
            username,
            email: input.email,
            role: input.role as Role,
          },
        }),
      );
    }),

  deleteUser: staffProcedure
    .input(
      z.object({
        id: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireManageableUser(ctx, input.id);

      await deleteUnusedAccount(ctx.db, input.id);
    }),

  bulkUpsert: staffProcedure
    .input(
      z.array(
        z.object({
          name: z.string(),
          username: z.string(),
          email: z.string(),
          password: z.string().max(128).optional(),
          role: assignableRoleSchema,
        }),
      ),
    )
    .output(z.array(safeUserSchema))
    .mutation(async ({ ctx, input }) => {
      for (const row of input) {
        assertCanAssignRole(ctx.session.user.role, row.role);
      }
      if (!ctx.session.user.organization) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Organization not found",
        });
      }

      const colleagues = await ctx.db.user.findMany({
        where: {
          email: { in: input.map((row) => row.email) },
          organizationId: ctx.session.user.organization.id,
        },
        select: { id: true, email: true, role: true },
      });
      for (const colleague of colleagues) {
        assertCanManageAccount(ctx.session.user, colleague);
      }
      const byEmail = new Map(colleagues.map((user) => [user.email, user]));
      const usernames = await claimIdentities(
        ctx.db,
        input.map((row) => ({ ...row, id: byEmail.get(row.email)?.id })),
      );

      const writes = Promise.all(
        input.map(async (userData, index) => {
          const username = usernames[index]!;
          const existingUser = byEmail.get(userData.email);

          const hashedPassword =
            "password" in userData && userData.password
              ? await hashPassword(userData.password)
              : null;

          if (existingUser) {
            return ctx.db.$transaction(async (tx) => {
              const updatedUser = await tx.user.update({
                where: { id: existingUser.id },
                data: {
                  name: userData.name,
                  username,
                  role: userData.role as Role,
                },
              });
              if (hashedPassword) {
                await saveCredentialPassword(
                  tx,
                  existingUser.id,
                  hashedPassword,
                );
                await tx.session.deleteMany({
                  where: { userId: existingUser.id },
                });
              }
              return updatedUser;
            });
          }

          return ctx.db.$transaction(async (tx) => {
            const createdUser = await tx.user.create({
              data: {
                name: userData.name,
                username,
                email: userData.email,
                organization: {
                  connect: { id: ctx.session.user.organization?.id },
                },
                role: userData.role as Role,
              },
            });

            if (hashedPassword) {
              await tx.account.create({
                data: {
                  accountId: createdUser.id,
                  userId: createdUser.id,
                  providerId: "credential",
                  password: hashedPassword,
                },
              });
            }
            return createdUser;
          });
        }),
      );
      return storingIdentity(writes);
    }),

  instructor_resetPassword: staffProcedure
    .input(
      z.object({
        email: z.string(),
        newPassword: newPasswordSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = await ctx.db.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });

      if (!user) {
        throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
      }

      // Cross-tenant password reset was previously possible for any instructor.
      await requireManageableUser(ctx, user.id);

      const hashedPassword = await hashPassword(input.newPassword);

      const existingAccountForInstructorReset = await ctx.db.account.findFirst({
        where: { userId: user.id, providerId: "credential" },
      });

      if (existingAccountForInstructorReset) {
        await ctx.db.account.update({
          where: { id: existingAccountForInstructorReset.id },
          data: { password: hashedPassword },
        });
      } else {
        await ctx.db.account.create({
          data: {
            accountId: user.id,
            userId: user.id,
            providerId: "credential",
            password: hashedPassword,
          },
        });
      }

      await ctx.db.session.deleteMany({ where: { userId: user.id } });

      return { message: "Password reset successfully" };
    }),

  changePassword: protectedProcedure
    .input(
      z.object({
        oldPassword: z.string().optional(),
        password: newPasswordSchema,
        confirmPassword: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      if (input.password !== input.confirmPassword) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Passwords do not match",
        });
      }

      const account = await ctx.db.account.findFirst({
        where: { userId: user.id, providerId: "credential" },
      });

      // Whether the old password is required is decided from stored state, never
      // from the client: omitting it must not skip verification.
      if (account?.password) {
        if (!input.oldPassword) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Current password is required",
          });
        }
        const isOldPasswordCorrect = await verifyPassword({
          password: input.oldPassword,
          hash: account.password,
        });
        if (!isOldPasswordCorrect) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Current password is incorrect",
          });
        }
      }

      const hashedPassword = await hashPassword(input.password);

      if (account) {
        await ctx.db.account.update({
          where: { id: account.id },
          data: { password: hashedPassword },
        });
      } else {
        await ctx.db.account.create({
          data: {
            accountId: user.id,
            userId: user.id,
            providerId: "credential",
            password: hashedPassword,
          },
        });
      }

      await endOtherSessions(ctx);

      return { message: "Password changed successfully" };
    }),

  // The one call a temporary-password session may make (see the tRPC gate).
  setInitialPassword: protectedProcedure
    .input(z.object({ newPassword: newPasswordSchema }))
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      if (user.passwordState !== "temporary") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            user.passwordState === "expired"
              ? "This one-time password has expired. Ask your college for a new one."
              : "There is no temporary password to replace.",
        });
      }

      const account = await ctx.db.account.findFirst({
        where: { userId: user.id, providerId: "credential" },
        select: { id: true, password: true },
      });
      if (
        account?.password &&
        (await verifyPassword({
          password: input.newPassword,
          hash: account.password,
        }))
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Choose a password different from the first one.",
        });
      }

      await saveCredentialPassword(
        ctx.db,
        user.id,
        await hashPassword(input.newPassword),
      );
      await ctx.db.user.update({
        where: { id: user.id },
        data: { oneTimePasswordUntil: null },
      });
      // Ends every session, including this one; the person signs in afresh.
      await ctx.db.session.deleteMany({ where: { userId: user.id } });

      return { ok: true };
    }),

  // Mints fresh one-time passwords for accounts that cannot sign in yet. Returns
  // each plaintext once for the slip, and a reason for every account left
  // untouched; nothing is stored or logged in the clear.
  issueOneTimePasswords: staffProcedure
    .input(z.object({ userIds: z.array(z.string()).min(1).max(1000) }))
    .mutation(async ({ ctx, input }) => {
      const users = await ctx.db.user.findMany({
        where: {
          id: { in: input.userIds },
          organizationId: ctx.session.user.organization?.id,
        },
        select: {
          id: true,
          name: true,
          username: true,
          disabledAt: true,
          oneTimePasswordUntil: true,
        },
      });
      const accounts = await ctx.db.account.findMany({
        where: { userId: { in: users.map((user) => user.id) } },
        select: { userId: true, providerId: true },
      });
      const providersByUser = new Map<string, Set<string>>();
      for (const account of accounts) {
        const providers = providersByUser.get(account.userId) ?? new Set();
        providers.add(account.providerId);
        providersByUser.set(account.userId, providers);
      }

      type Person = { name: string; username: string };
      const issued: (Person & { oneTimePassword: string })[] = [];
      const skipped: (Person & {
        reason: "disabled" | "social" | "own-password";
      })[] = [];

      for (const user of users) {
        const person = { name: user.name, username: user.username };
        const providers = providersByUser.get(user.id) ?? new Set<string>();
        // An own password, another service's sign-in, or a disabled account is
        // never touched, even inside a whole-list select.
        if (user.disabledAt) {
          skipped.push({ ...person, reason: "disabled" });
        } else if (providers.has("google") || providers.has("github")) {
          skipped.push({ ...person, reason: "social" });
        } else if (providers.has("credential") && !user.oneTimePasswordUntil) {
          skipped.push({ ...person, reason: "own-password" });
        } else {
          const oneTimePassword = await setTemporaryPassword(ctx.db, user.id);
          issued.push({ ...person, oneTimePassword });
        }
      }

      logger.info(
        {
          actorId: ctx.session.user.id,
          issued: issued.map((person) => person.username),
          skipped: skipped.length,
        },
        "issued one-time passwords",
      );

      return { issued, skipped };
    }),

  getUserProfile: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    const userProfile = await ctx.db.user.findUnique({
      where: {
        id: currentUser.id,
      },
      include: {
        profile: true,
      },
    });

    return userProfile;
  }),

  checkUserPassword: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    const credentialAccount = await ctx.db.account.findFirst({
      where: {
        userId: currentUser.id,
        providerId: "credential",
      },
      select: {
        password: true,
      },
    });

    return {
      isPasswordExists:
        credentialAccount !== null && credentialAccount.password !== null,
      email: currentUser.email,
    };
  }),

  getUserSessions: protectedProcedure.query(async ({ ctx }) => {
    const currentUser = ctx.session.user;

    // Narrow selects: the full rows carry session bearer tokens, password
    // hashes and provider access tokens, none of which the UI needs.
    const sessions = await ctx.db.session.findMany({
      where: { userId: currentUser.id },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        updatedAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const accounts = await ctx.db.account.findMany({
      where: { userId: currentUser.id },
      select: { id: true, providerId: true, accountId: true, createdAt: true },
    });

    return {
      sessions,
      accounts,
      currentSessionId: ctx.session.session?.id ?? null,
    };
  }),

  deleteOtherSessions: protectedProcedure.mutation(async ({ ctx }) => {
    requireOwnSession(ctx);
    await endOtherSessions(ctx);
  }),

  deleteSession: protectedProcedure
    .input(
      z.object({
        sessionId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const currentUser = requireOwnSession(ctx);

      const session = await ctx.db.session.findFirst({
        where: {
          id: input.sessionId,
          userId: currentUser.id,
        },
        select: { id: true },
      });

      if (!session) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Session not found",
        });
      }

      await ctx.db.session.delete({
        where: { id: input.sessionId },
      });
    }),

  getTutorActivityData: protectedProcedure
    .input(
      z.object({
        search: z.string().optional(),
        filter: z.array(z.string()).optional(),
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(10),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      const { search, filter, page, limit } = input;

      if (currentUser.role !== "INSTRUCTOR" && currentUser.role !== "MENTOR") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You do not have access to this data",
        });
      }

      const enrolledCourses = await ctx.db.enrolledUsers.findMany({
        where: { username: currentUser.username, courseId: { not: null } },
        select: { courseId: true },
      });
      const enrolment = {
        courseId: {
          in: [
            ...new Set(enrolledCourses.flatMap((row) => row.courseId ?? [])),
          ],
        },
        ...(currentUser.role === "MENTOR" && {
          mentorUsername: currentUser.username,
        }),
      };
      const people = {
        role: { in: ["STUDENT", "MENTOR"] },
        organizationId: currentUser.organizationId ?? "",
        enrolledUsers: { some: enrolment },
        AND: userTableFilters(filter),
        ...matchesPerson(search),
      } satisfies Prisma.UserWhereInput;
      const listed = {
        ...people,
        AND: [...people.AND, ...lastSeenFilters(filter)],
      };

      const now = Date.now();
      const seenSince = (hours: number) => ({
        lastSeen: { gte: new Date(now - hours * 60 * 60 * 1000) },
      });
      const count = (lastSeen: Prisma.UserWhereInput) =>
        ctx.db.user.count({ where: { ...people, ...lastSeen } });

      const [
        rows,
        totalItems,
        activeCount,
        neverSeenCount,
        last1hCount,
        last24hCount,
        last7dCount,
      ] = await Promise.all([
        ctx.db.user.findMany({
          where: listed,
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            mobile: true,
            image: true,
            role: true,
            lastSeen: true,
            createdAt: true,
            updatedAt: true,
            enrolledUsers: {
              where: enrolment,
              select: { courseId: true, mentorUsername: true },
              orderBy: oldestEnrolment,
            },
          },
          orderBy: [
            { lastSeen: { sort: "desc", nulls: "last" } },
            { username: "asc" },
          ],
          skip: (page - 1) * limit,
          take: limit,
        }),
        ctx.db.user.count({ where: listed }),
        count({ lastSeen: { gte: onlineSince() } }),
        count({ lastSeen: null }),
        count(seenSince(1)),
        count(seenSince(24)),
        count(seenSince(24 * 7)),
      ]);

      return {
        users: rows.map(({ enrolledUsers: [first], ...user }) => ({
          ...user,
          courseId: first?.courseId ?? null,
          mentorUsername: first?.mentorUsername ?? null,
        })),
        totalItems,
        activeCount,
        neverSeenCount,
        last1hCount,
        last24hCount,
        last7dCount,
      };
    }),

  getTutorManageUsersData: protectedProcedure
    .input(
      z.object({
        search: z.string().optional(),
        sort: z.string().default("name"),
        direction: z.string().default("asc"),
        filter: z.array(z.string()).optional(),
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(10),
      }),
    )
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      const { search, sort, direction, filter, page, limit } = input;

      if (currentUser.role !== "INSTRUCTOR" && currentUser.role !== "MENTOR") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You do not have access to this data",
        });
      }

      const isInstructor = currentUser.role === "INSTRUCTOR";
      // Instructors see everyone in the organisation, enrolled or not.
      const where = {
        AND: userTableFilters(filter),
        ...matchesPerson(search),
        ...(isInstructor
          ? {
              role: { in: ["STUDENT", "MENTOR"] },
              organizationId: currentUser.organizationId ?? "",
            }
          : {
              enrolledUsers: {
                some: { mentorUsername: currentUser.username },
              },
            }),
      } satisfies Prisma.UserWhereInput;

      const [rows, totalItems] = await Promise.all([
        ctx.db.user.findMany({
          where,
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            role: true,
            disabledAt: true,
            enrolledUsers: {
              where: isInstructor
                ? {
                    course: {
                      enrolledUsers: {
                        some: { username: currentUser.username },
                      },
                    },
                  }
                : { mentorUsername: currentUser.username },
              select: { courseId: true, mentorUsername: true },
              orderBy: oldestEnrolment,
            },
          },
          orderBy: [userTableSort(sort, direction), { username: "asc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        ctx.db.user.count({ where }),
      ]);
      const allUsers = rows.map(({ enrolledUsers: [first], ...user }) => ({
        ...user,
        courseId: first?.courseId ?? null,
        mentorUsername: first?.mentorUsername ?? null,
      }));

      return {
        users: allUsers,
        totalItems,
        userRole: currentUser.role,
        isAdmin: currentUser.isAdmin,
      };
    }),

  /**
   * The page at `/u/<username>`, where a handle can stand for the username.
   * The deploy checks call this by name.
   */
  getPublicProfile: publicProcedure
    .input(z.object({ username: z.string().max(200) }))
    .query(({ ctx, input }) => getProfilePage(ctx, input.username)),

  /** Off means only me. `profile.setAudience` says how far "on" reaches. */
  setProfilePublic: protectedProcedure
    .input(z.object({ isPublic: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      return ctx.db.user.update({
        where: { id: ctx.session.user.id },
        data: { isProfilePublic: input.isPublic },
        select: { isProfilePublic: true },
      });
    }),

  // Update headline + skills (profile extended fields)
  updateProfileExtended: protectedProcedure
    .input(
      z.object({
        headline: z.string().max(120).optional(),
        skills: z.array(z.string()).max(30).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      return ctx.db.profile.upsert({
        where: { userId },
        create: { userId, ...input },
        update: input,
      });
    }),

  disableUser: staffProcedure
    .input(
      z.object({
        id: z.string(),
      }),
    )
    .mutation(async ({ ctx, input: { id } }) => {
      await requireManageableUser(ctx, id);

      const user = await ctx.db.user.findUnique({
        where: { id },
        select: { disabledAt: true },
      });

      if (!user) {
        throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
      }

      if (user.disabledAt) {
        const updatedUser = await ctx.db.user.update({
          where: { id },
          data: { disabledAt: null },
        });
        return {
          message: "User enabled successfully",
          user: updatedUser,
          action: "enabled" as const,
        };
      }

      await ctx.db.session.deleteMany({
        where: { userId: id },
      });

      const updatedUser = await ctx.db.user.update({
        where: { id },
        data: { disabledAt: new Date() },
      });

      return {
        message: "User disabled successfully",
        user: updatedUser,
        action: "disabled" as const,
      };
    }),
});
