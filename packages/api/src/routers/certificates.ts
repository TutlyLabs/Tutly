import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { TRPCContext } from "../trpc";
import { isStaffOfOrganization } from "../lib/authorization";
import {
  certificateWaitsFor,
  findCertificate,
  getProgress,
  initialsOf,
  issueCertificate,
  parseNumber,
  toPaper,
} from "../lib/certificates";
import { audienceOf, isUnder18 } from "../lib/profile/audience";
import { createTRPCRouter, protectedProcedure, publicProcedure } from "../trpc";

type SessionUser = NonNullable<NonNullable<TRPCContext["session"]>["user"]>;

function requireStudent(user: SessionUser) {
  if (user.role !== "STUDENT")
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only students can access certificates",
    });
  return user;
}

export const certificatesRouter = createTRPCRouter({
  getStudentCertificateData: protectedProcedure.query(async ({ ctx }) => {
    const user = requireStudent(ctx.session.user);
    const progress = await getProgress(ctx.db, user);
    return {
      courses: progress.map((course) => ({
        courseId: course.courseId,
        courseTitle: course.courseTitle,
        assignmentsSubmitted: course.assignmentsSubmitted,
        totalPoints: course.totalPoints,
        totalAssignments: course.totalAssignments,
      })),
      currentUser: {
        name: user.name,
        username: user.username,
        organizationName: user.organization?.name ?? null,
      },
    };
  }),

  /** Every course with its certificate, or with what is still missing. */
  mine: protectedProcedure.query(async ({ ctx }) => {
    const user = requireStudent(ctx.session.user);
    const [progress, certificates] = await Promise.all([
      getProgress(ctx.db, user),
      ctx.db.certificate.findMany({
        where: { userId: user.id },
        orderBy: { finishedAt: "desc" },
      }),
    ]);
    const now = new Date();
    return {
      /** What would stand on a new certificate. */
      studentName: user.name,
      collegeLogo: user.organization?.logo ?? null,
      certificates: certificates.map((certificate) => ({
        ...toPaper(certificate),
        courseId: certificate.courseId,
        takenBackAt: certificate.takenBackAt,
      })),
      open: progress
        .filter(
          ({ courseId }) =>
            !certificates.some((each) => each.courseId === courseId),
        )
        .map((course) => ({
          courseId: course.courseId,
          courseTitle: course.courseTitle,
          handedIn: course.assignmentsSubmitted,
          assignments: course.totalAssignments,
          endDate: course.endDate,
          waitsFor: certificateWaitsFor(course, now),
        })),
    };
  }),

  /**
   * Writes a finished course down. From then on, whoever has the number can
   * check it, so this only happens when the student asks for it.
   */
  issue: protectedProcedure
    .input(z.object({ courseId: z.string() }))
    .mutation(async ({ ctx, input: { courseId } }) => {
      const user = requireStudent(ctx.session.user);
      // It stays, whatever has been added to the course since.
      const existing = await findCertificate(ctx.db, user.id, courseId);
      if (existing) return toPaper(existing);

      const progress = (await getProgress(ctx.db, user)).find(
        (course) => course.courseId === courseId,
      );
      if (!progress)
        throw new TRPCError({ code: "NOT_FOUND", message: "Course not found" });
      const waits = certificateWaitsFor(progress, new Date());
      if (waits)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            waits === "ASSIGNMENTS"
              ? "Hand in all assignments of the course first"
              : "You can get the certificate when the course has ended",
        });
      const student = {
        id: user.id,
        name: user.name,
        username: user.username,
        college: user.organization?.name ?? null,
        signer: user.organization?.certificateSigner ?? null,
      };
      return toPaper(await issueCertificate(ctx.db, student, progress));
    }),

  /** For anyone who has a number, with or without an account. */
  check: publicProcedure
    .input(z.object({ number: z.string().max(40) }))
    .query(async ({ ctx, input }) => {
      const number = parseNumber(input.number);
      const certificate =
        number &&
        (await ctx.db.certificate.findUnique({
          where: { number },
          include: {
            user: {
              select: {
                organizationId: true,
                disabledAt: true,
                isProfilePublic: true,
                organization: { select: { logo: true, modules: true } },
                profile: {
                  select: {
                    handle: true,
                    audience: true,
                    hiddenSections: true,
                    dateOfBirth: true,
                  },
                },
              },
            },
          },
        }));
      if (!certificate) return { status: "UNKNOWN" as const };

      const { user } = certificate;
      const now = new Date();
      const paper = toPaper(certificate);
      const isOpen = !user.disabledAt && audienceOf(user, now) === "ANYONE";
      const viewer = ctx.session?.user;
      return {
        status: certificate.takenBackAt
          ? ("TAKEN_BACK" as const)
          : ("REAL" as const),
        ...paper,
        // Nobody under 18 is named in public.
        studentName: isUnder18(user.profile?.dateOfBirth ?? null, now)
          ? initialsOf(paper.studentName)
          : paper.studentName,
        collegeLogo: user.organization?.logo ?? null,
        takenBackAt: certificate.takenBackAt,
        /** The student's page, when it is open to anyone. */
        handle: isOpen ? (user.profile?.handle ?? null) : null,
        canTakeBack: Boolean(
          viewer && isStaffOfOrganization(viewer, user.organizationId),
        ),
      };
    }),

  /** Staff of the college. It can be given back, the number stays the same. */
  setTakenBack: protectedProcedure
    .input(z.object({ number: z.string().max(40), isTakenBack: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const number = parseNumber(input.number);
      const certificate =
        number &&
        (await ctx.db.certificate.findUnique({
          where: { number },
          select: { user: { select: { organizationId: true } } },
        }));
      if (
        !certificate ||
        !isStaffOfOrganization(
          ctx.session.user,
          certificate.user.organizationId,
        )
      )
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Certificate not found",
        });
      await ctx.db.certificate.update({
        where: { number },
        data: { takenBackAt: input.isTakenBack ? new Date() : null },
      });
      return { isTakenBack: input.isTakenBack };
    }),
});
