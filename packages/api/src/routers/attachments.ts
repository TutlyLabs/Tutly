import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { attachmentType, submissionMode } from "@tutly/db/browser";
import { writeSandpackTemplate } from "@tutly/storage";

import {
  requireAssignmentManageAccess,
  requireClassManageAccess,
  requireCourseManageAccess,
} from "../lib/authorization";
import {
  copyAssignments,
  copyOptions,
  copySources,
  requireCoursesOfOneCollege,
  undoCopyAssignments,
} from "../lib/copy-assignments";
import { requireDeletableAssignment } from "../lib/deletions";
import { parseDueDate } from "../lib/india-time";
import { announce } from "../lib/notifications/announce";
import { sandpackTemplateSchema } from "../lib/sandpack-template-schema";
import { locatorFrom, locatorSelect } from "../lib/storage-locator";
import { testNamesOf } from "../lib/test-names";
import { courseIdSchema, paginationSchema, toPage } from "../schemas/common";
import {
  copiedAssignmentsSchema,
  copyAssignmentsSchema,
  copyOptionsInputSchema,
  copyOptionsSchema,
  copySourcesInputSchema,
  copySourcesSchema,
} from "../schemas/copy-assignments";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

export const attachmentsRouter = createTRPCRouter({
  createAttachment: permissionProcedure("assignment", "create")
    .input(
      z.object({
        title: z.string(),
        details: z.string().optional(),
        detailsJson: z.any().optional(),
        link: z.string().optional(),
        dueDate: z.date().transform(parseDueDate).optional(),
        attachmentType: z.enum([
          "ASSIGNMENT",
          "GITHUB",
          "ZOOM",
          "OTHERS",
        ] as const),
        courseId: z.string().optional(),
        classId: z.string().optional(),
        maxSubmissions: z.number().optional(),
        submissionMode: z.enum([
          "HTML_CSS_JS",
          "REACT",
          "EXTERNAL_LINK",
          "SANDBOX",
          "WORKSPACE",
          "GIT",
        ]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      if (!input.courseId && !input.classId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "An assignment needs a course or a class",
        });
      }
      // The role grant alone does not say *which* course may be written to.
      if (input.courseId) await requireCourseManageAccess(ctx, input.courseId);
      const cls = input.classId
        ? await requireClassManageAccess(ctx, input.classId)
        : null;

      const attachment = await ctx.db.attachment.create({
        data: {
          title: input.title,
          classId: input.classId ?? null,
          link: input.link ?? null,
          details: input.details ?? null,
          detailsJson: input.detailsJson ?? null,
          attachmentType: input.attachmentType as attachmentType,
          submissionMode: input.submissionMode as submissionMode,
          dueDate: input.dueDate ?? null,
          courseId: input.courseId ?? null,
          maxSubmissions: input.maxSubmissions ?? null,
        },
      });

      // Post activity to course chat group (fire-and-forget)
      if (input.attachmentType === "ASSIGNMENT" && input.courseId) {
        const group = await ctx.db.chatGroup.findFirst({
          where: { courseId: input.courseId, type: "COURSE" },
        });
        if (group) {
          await ctx.db.message.create({
            data: {
              groupId: group.id,
              senderId: currentUser.id,
              content: `📝 New assignment: ${input.title}${input.dueDate ? ` · Due ${input.dueDate.toLocaleDateString()}` : ""}`,
              type: "ACTIVITY",
              metadata: {
                event: "ASSIGNMENT_CREATED",
                attachmentId: attachment.id,
              },
            },
          });
        }
      }

      if (input.attachmentType === "ASSIGNMENT") {
        announce(ctx.db, {
          type: "ASSIGNMENT_CREATED",
          objectId: attachment.id,
          courseId: input.courseId ?? cls?.courseId ?? null,
          causedById: currentUser.id,
        });
      }

      return attachment;
    }),

  deleteAttachment: permissionProcedure("assignment", "delete")
    .input(
      z.object({
        id: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireAssignmentManageAccess(ctx, input.id);
      await requireDeletableAssignment(ctx.db, input.id);

      return ctx.db.attachment.delete({
        where: {
          id: input.id,
        },
      });
    }),

  updateAttachment: permissionProcedure("assignment", "update")
    .input(
      z.object({
        id: z.string(),
        title: z.string(),
        details: z.string().optional(),
        detailsJson: z.any().optional(),
        link: z.string().optional(),
        dueDate: z.date().transform(parseDueDate).optional(),
        attachmentType: z.enum([
          "ASSIGNMENT",
          "GITHUB",
          "ZOOM",
          "OTHERS",
        ] as const),
        courseId: z.string().optional(),
        classId: z.string().optional(),
        maxSubmissions: z.number().optional(),
        submissionMode: z.enum([
          "HTML_CSS_JS",
          "REACT",
          "EXTERNAL_LINK",
          "SANDBOX",
          "WORKSPACE",
          "GIT",
        ]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireAssignmentManageAccess(ctx, input.id);
      // Re-targeting an attachment needs manage rights on the destination too.
      if (input.courseId) await requireCourseManageAccess(ctx, input.courseId);
      if (input.classId) await requireClassManageAccess(ctx, input.classId);

      const attachment = await ctx.db.attachment.update({
        where: {
          id: input.id,
        },
        data: {
          title: input.title,
          classId: input.classId ?? null,
          link: input.link ?? null,
          details: input.details ?? null,
          detailsJson: input.detailsJson ?? null,
          attachmentType: input.attachmentType as attachmentType,
          submissionMode: input.submissionMode as submissionMode,
          dueDate: input.dueDate ?? null,
          courseId: input.courseId ?? null,
          maxSubmissions: input.maxSubmissions ?? null,
        },
      });

      return attachment;
    }),

  /** Whether students may show their hand-ins of this assignment to others. */
  setStaysPrivate: protectedProcedure
    .input(z.object({ id: z.string(), staysPrivate: z.boolean() }))
    .mutation(async ({ ctx, input: { id, staysPrivate } }) => {
      await requireAssignmentManageAccess(ctx, id);
      await ctx.db.attachment.update({
        where: { id },
        data: { staysPrivate },
        select: { id: true },
      });
      return { staysPrivate };
    }),

  getCourseAssignments: protectedProcedure
    .input(
      z.object({
        courseId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const ownEnrolment = {
        username: ctx.session.user.username,
        courseId: input.courseId,
      };
      const enrolments = await ctx.db.enrolledUsers.count({
        where: ownEnrolment,
      });
      if (enrolments === 0) return [];

      return ctx.db.attachment.findMany({
        where: {
          attachmentType: "ASSIGNMENT",
          OR: [
            { courseId: input.courseId },
            { courseId: null, class: { courseId: input.courseId } },
          ],
        },
        select: {
          id: true,
          title: true,
          link: true,
          dueDate: true,
          classId: true,
          courseId: true,
          submissionMode: true,
          maxSubmissions: true,
          createdAt: true,
          submissions: {
            where: { enrolledUser: ownEnrolment, status: "SUBMITTED" },
            select: {
              id: true,
              enrolledUserId: true,
              submissionDate: true,
              points: {
                select: { category: true, score: true, maxScore: true },
              },
              review: { select: { status: true } },
            },
            orderBy: [{ submissionDate: "asc" }, { id: "asc" }],
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
    }),
  // Writes the starter/hidden-test payload for an assignment, so it must be
  // gated exactly like any other assignment mutation — otherwise a student can
  // overwrite the hidden tests they are graded against.
  updateAttachmentSandboxTemplate: permissionProcedure(
    "workspace",
    "uploadStarter",
  )
    .input(
      z.object({
        id: z.string(),
        sandboxTemplate: z.any(),
      }),
    )
    .mutation(async ({ ctx, input: { id, sandboxTemplate } }) => {
      await requireAssignmentManageAccess(ctx, id);

      const parsed = sandpackTemplateSchema.safeParse(sandboxTemplate);
      if (!parsed.success) {
        const first = parsed.error.issues[0];
        const path = first?.path?.join(".") ?? "(root)";
        // Input-validation feedback on a user-authored file, not internal error text.
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Invalid tutly.json at ${path}: ${first?.message ?? "schema mismatch"}`,
        });
      }
      const existing = await ctx.db.attachment.findUnique({
        where: { id },
        select: locatorSelect,
      });
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Assignment not found",
        });
      }

      await writeSandpackTemplate(locatorFrom(existing), parsed.data);
      return ctx.db.attachment.update({
        where: { id },
        data: { updatedAt: new Date(), testNames: testNamesOf(parsed.data) },
        select: { id: true, updatedAt: true },
      });
    }),

  listUnlinkedAssignments: permissionProcedure("assignment", "link")
    .input(
      paginationSchema.extend({
        courseId: courseIdSchema,
        search: z.string().trim().max(100).optional(),
      }),
    )
    .query(async ({ ctx, input: { courseId, search, page, limit } }) => {
      await requireCourseManageAccess(ctx, courseId);
      const where = {
        attachmentType: "ASSIGNMENT" as const,
        classId: null,
        courseId,
        ...(search && {
          title: { contains: search, mode: "insensitive" as const },
        }),
      };
      const [items, total] = await Promise.all([
        ctx.db.attachment.findMany({
          where,
          select: {
            id: true,
            title: true,
            submissionMode: true,
            dueDate: true,
            course: { select: { id: true, title: true } },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        ctx.db.attachment.count({ where }),
      ]);
      return toPage(items, total, { page, limit });
    }),

  /** Kept for installed apps; new clients use `listUnlinkedAssignments`. */
  // `courseId` is now required: without it the query spanned every tenant's
  // unlinked assignments, and Attachment carries no owner to scope it by.
  getUnlinkedAssignments: permissionProcedure("assignment", "link")
    .input(
      z.object({
        courseId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      await requireCourseManageAccess(ctx, input.courseId);

      return ctx.db.attachment.findMany({
        where: {
          attachmentType: "ASSIGNMENT",
          classId: null,
          courseId: input.courseId,
        },
        include: {
          course: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: "desc" },
      });
    }),

  linkAssignmentToClass: permissionProcedure("assignment", "link")
    .input(
      z.object({
        attachmentId: z.string(),
        classId: z.string(),
        courseId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireAssignmentManageAccess(ctx, input.attachmentId);
      await requireCourseManageAccess(ctx, input.courseId);
      const cls = await requireClassManageAccess(ctx, input.classId);
      if (cls.courseId !== input.courseId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Class does not belong to that course",
        });
      }

      return ctx.db.attachment.update({
        where: { id: input.attachmentId },
        data: {
          classId: input.classId,
          courseId: input.courseId,
        },
      });
    }),

  /** The courses to copy from: those one runs in the same college. */
  getCopySources: permissionProcedure("assignment", "create")
    .input(copySourcesInputSchema)
    .output(copySourcesSchema)
    .query(async ({ ctx, input }) =>
      copySources(
        ctx,
        await requireCoursesOfOneCollege(ctx, input.intoCourseIds),
      ),
    ),

  /** The assignments of one course, with a class for each in the others. */
  getCopyOptions: permissionProcedure("assignment", "create")
    .input(copyOptionsInputSchema)
    .output(copyOptionsSchema)
    .query(async ({ ctx, input: { fromCourseId, intoCourseIds } }) => {
      const [from, ...into] = await requireCoursesOfOneCollege(ctx, [
        fromCourseId,
        ...intoCourseIds,
      ]);
      return copyOptions(ctx.db, from!, into);
    }),

  /** All or none. Hand-ins, marks and runs stay where they are. */
  copyAssignments: permissionProcedure("assignment", "create")
    .input(copyAssignmentsSchema)
    .output(copiedAssignmentsSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const [from, ...into] = await requireCoursesOfOneCollege(ctx, [
        input.fromCourseId,
        ...input.into.map(({ courseId }) => courseId),
      ]);
      const { copies, isNew } = await copyAssignments(
        ctx.db,
        userId,
        from!,
        into,
        input,
      );
      if (isNew) {
        for (const { id, courseId } of copies) {
          announce(ctx.db, {
            type: "ASSIGNMENT_CREATED",
            objectId: id,
            courseId,
            causedById: userId,
          });
        }
      }
      return { copies };
    }),

  /** Takes the input of the copy. Refused once a student has started. */
  undoCopyAssignments: permissionProcedure("assignment", "delete")
    .input(copyAssignmentsSchema)
    .output(z.object({ deleted: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const into = await requireCoursesOfOneCollege(
        ctx,
        input.into.map(({ courseId }) => courseId),
      );
      return undoCopyAssignments(ctx.db, ctx.session.user.id, into, input);
    }),
});
