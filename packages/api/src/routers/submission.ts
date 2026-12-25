import { createHmac, randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type {
  AssignmentArtifact,
  Attachment,
  EnrolledUsers,
  Point,
  submission,
  User,
} from "@tutly/db/browser";
import {
  readSandpackTemplate,
  readSubmission,
  writeSubmission,
} from "@tutly/storage";
import {
  isCodeSandboxHost,
  isValidCodeSandboxUrl,
} from "@tutly/utils/codesandbox";

import type { SandpackTemplate } from "../lib/template-policy";
import {
  canManageAssignment,
  getStudentEnrollmentForAssignment,
  requireAssignmentReadAccess,
  requireSubmissionReadAccess,
  requireSubmissionReviewAccess,
} from "../lib/authorization";
import {
  idempotencyKeySchema,
  idempotentId,
  withLock,
} from "../lib/idempotency";
import { enqueueTestRun } from "../lib/runner-client";
import { locatorFrom, locatorSelect } from "../lib/storage-locator";
import {
  createSubmissionWithinLimit,
  queueTestRun,
} from "../lib/submission-writes";
import { submissionAccessInclude } from "../lib/workspace-access";
import {
  assignmentIdSchema,
  courseIdSchema,
  sandpackFilesSchema,
  usernameSchema,
} from "../schemas/common";
import {
  filterSubmissionInput,
  isTemplateOnly,
  mergeForAudience,
} from "../lib/template-policy";
import {
  buildWorkspaceObjectKey,
  getArtifactDownloadUrl,
  getArtifactUploadUrl,
  workspaceArtifactBucket,
} from "../lib/workspace-artifacts";
import { defaultWorkspaceConfig } from "../lib/workspace-config";
import { recordAct } from "../lib/engagement/record-act";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

export type AssignmentDetails = {
  id: string;
  maxSubmissions: number;
  class: {
    courseId: string;
  };
};

export type MentorDetails = {
  mentor: {
    username: string;
  };
};

export type SubmissionWithDetails = {
  enrolledUser: EnrolledUsers & {
    user: User;
  };
  points: Array<Point>;
  assignment: Attachment;
  submissionCount?: number;
  submissionIndex?: number;
} & submission;

const artifactUploadInput = z.object({
  fileName: z.string().default("workspace.zip"),
  mimeType: z.string().default("application/zip"),
  sizeBytes: z.number().int().min(0).optional(),
  checksum: z.string().optional(),
  manifest: z.any().optional(),
});

function signWorkspaceToken(input: {
  assignmentId: string;
  submissionId: string;
  userId: string;
}) {
  const expiresAt = Date.now() + 1000 * 60 * 60 * 8;
  const payload = {
    assignmentId: input.assignmentId,
    submissionId: input.submissionId,
    userId: input.userId,
    expiresAt,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
    "base64url",
  );
  const secret =
    process.env.WORKSPACE_AGENT_SECRET ??
    process.env.AUTH_SECRET ??
    "tutly-development-workspace-agent-secret";
  const signature = createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

function sandpackFilesToFilesMap(input: unknown): Record<string, string> {
  if (!input || typeof input !== "object") return {};
  const out: Record<string, string> = {};
  for (const [path, entry] of Object.entries(
    input as Record<string, unknown>,
  )) {
    if (typeof entry === "string") {
      out[path] = entry;
    } else if (entry && typeof entry === "object" && "code" in entry) {
      const code = (entry as { code?: unknown }).code;
      out[path] = typeof code === "string" ? code : "";
    }
  }
  return out;
}

function findDeletedTemplatePaths(
  submitted: Record<string, string>,
  template: { files?: Record<string, unknown> } | null,
): string[] {
  const files = template?.files ?? {};
  const have = new Set(Object.keys(submitted));
  const deleted: string[] = [];
  for (const [path, entry] of Object.entries(files)) {
    const sf =
      typeof entry === "string" || (entry && typeof entry === "object")
        ? (entry as Parameters<typeof isTemplateOnly>[1])
        : undefined;
    if (isTemplateOnly(path, sf)) continue;
    if (!have.has(path)) deleted.push(path);
  }
  return deleted;
}

export const submissionRouter = createTRPCRouter({
  createSubmission: protectedProcedure
    .input(
      z.object({
        assignmentDetails: z.object({
          id: assignmentIdSchema,
          maxSubmissions: z.number(),
          class: z.object({
            courseId: courseIdSchema,
          }),
        }),
        idempotencyKey: idempotencyKeySchema,
        files: sandpackFilesSchema,
        mentorDetails: z.object({
          mentor: z.object({
            username: usernameSchema,
          }),
        }),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { user } = ctx.session;

      const submissionId = input.idempotencyKey
        ? idempotentId(
            user.id,
            `submission:${input.assignmentDetails.id}`,
            input.idempotencyKey,
          )
        : randomUUID();
      const repeated = await ctx.db.submission.findUnique({
        where: { id: submissionId },
      });
      if (repeated) return repeated;

      const submissions = await ctx.db.submission.findMany({
        where: {
          attachmentId: input.assignmentDetails.id,
          enrolledUser: {
            username: user.username,
          },
          status: "SUBMITTED",
        },
      });

      if (submissions.length >= input.assignmentDetails.maxSubmissions) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Maximum submission limit reached",
        });
      }

      const enrolledUser = await ctx.db.enrolledUsers.findUnique({
        where: {
          username_courseId_mentorUsername: {
            username: user.username,
            courseId: input.assignmentDetails.class.courseId,
            mentorUsername: input.mentorDetails.mentor.username,
          },
        },
      });
      if (!enrolledUser) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Not enrolled in this course",
        });
      }

      // Load template to validate the submission (no deletions allowed).
      const templateAttachment = await ctx.db.attachment.findUnique({
        where: { id: input.assignmentDetails.id },
        select: locatorSelect,
      });
      const locator = templateAttachment
        ? locatorFrom(templateAttachment)
        : null;
      type Template = Awaited<ReturnType<typeof readSandpackTemplate>>;
      let template: Template = null;
      if (locator) {
        try {
          template = await readSandpackTemplate(locator);
        } catch {
          template = null;
        }
      }

      const submittedRaw = sandpackFilesToFilesMap(input.files);
      const missing = findDeletedTemplatePaths(submittedRaw, template);
      if (missing.length > 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Cannot delete template files. Restore: ${missing
            .slice(0, 5)
            .join(", ")}${missing.length > 5 ? "…" : ""}`,
        });
      }

      // Drop hidden/solution/test paths before storing — server-side enforcement.
      const submittedFiles = template
        ? filterSubmissionInput(
            submittedRaw,
            template as unknown as SandpackTemplate,
          )
        : submittedRaw;

      if (!locator) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message:
            "Assignment is missing storage locator (org/course mapping).",
        });
      }

      await writeSubmission(locator, submissionId, submittedFiles);

      const { submission, extra: run } = await createSubmissionWithinLimit(
        ctx.db,
        {
          username: user.username,
          data: {
            id: submissionId,
            attachmentId: input.assignmentDetails.id,
            enrolledUserId: enrolledUser.id,
          },
        },
        async (tx, created, assignment) => {
          await tx.events.create({
            data: {
              eventCategory: "ASSIGNMENT_SUBMISSION",
              causedById: user.id,
              eventCategoryDataId: created.id,
            },
          });
          if (assignment.submissionMode !== "SANDBOX") return null;
          return queueTestRun(tx, {
            submissionId: created.id,
            assignmentId: created.attachmentId,
            trigger: "auto-submit",
            userId: user.id,
          });
        },
      );

      if (run) void enqueueTestRun(run.id);

      recordAct(ctx.db, {
        type: "submission.submitted",
        submissionId: submission.id,
      });
      return submission;
    }),

  addOverallFeedback: permissionProcedure("submission", "feedback")
    .input(
      z.object({
        submissionId: z.string(),
        feedback: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireSubmissionReviewAccess(ctx, input.submissionId);

      const submission = await ctx.db.submission.findUnique({
        where: {
          id: input.submissionId,
          status: "SUBMITTED",
        },
      });

      if (!submission) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Submission not found",
        });
      }

      const updatedSubmission = await ctx.db.submission.update({
        where: {
          id: input.submissionId,
          status: "SUBMITTED",
        },
        data: {
          overallFeedback: input.feedback,
        },
      });

      return updatedSubmission;
    }),

  // Same rule as points.deleteSubmission: the static `submission:delete` grant
  // (MENTOR and above) plus review access to that specific submission.
  deleteSubmission: permissionProcedure("submission", "delete")
    .input(
      z.object({
        submissionId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { attachmentId: assignmentId, enrolledUser } =
        await requireSubmissionReviewAccess(ctx, input.submissionId);

      await ctx.db.submission.delete({
        where: {
          id: input.submissionId,
          status: "SUBMITTED",
        },
      });

      recordAct(ctx.db, {
        type: "submission.removed",
        assignmentId,
        username: enrolledUser.username,
      });
      return { id: input.submissionId };
    }),

  submitExternalLink: protectedProcedure
    .input(
      z.object({
        assignmentId: z.string(),
        maxSubmissions: z.number(),
        idempotencyKey: idempotencyKeySchema,
        externalLink: z
          .string()
          .url()
          .max(2048)
          .refine(
            (link) => {
              try {
                if (!isCodeSandboxHost(new URL(link).hostname)) return true;
              } catch {
                return false;
              }
              return isValidCodeSandboxUrl(link);
            },
            { message: "Invalid CodeSandbox URL" },
          ),
        courseId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { user } = ctx.session;

      const mentorDetails = await ctx.db.enrolledUsers.findFirst({
        where: {
          username: user.username,
          courseId: input.courseId,
        },
        select: {
          mentor: {
            select: {
              username: true,
            },
          },
        },
      });

      if (!mentorDetails) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Mentor not found",
        });
      }

      const mentorUsername = mentorDetails.mentor?.username ?? "";

      const enrolledUser = await ctx.db.enrolledUsers.findUnique({
        where: {
          username_courseId_mentorUsername: {
            username: user.username,
            courseId: input.courseId,
            mentorUsername: mentorUsername,
          },
        },
      });

      if (!enrolledUser) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Not enrolled in this course",
        });
      }

      const { submission } = await createSubmissionWithinLimit(ctx.db, {
        username: user.username,
        data: {
          id: input.idempotencyKey
            ? idempotentId(
                user.id,
                `submission:${input.assignmentId}`,
                input.idempotencyKey,
              )
            : undefined,
          enrolledUserId: enrolledUser.id,
          attachmentId: input.assignmentId,
          submissionLink: input.externalLink,
        },
      });
      recordAct(ctx.db, {
        type: "submission.submitted",
        submissionId: submission.id,
      });
      return submission;
    }),

  getSubmissionForPlayground: protectedProcedure
    .input(z.object({ submissionId: z.string() }))
    .query(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      const scoped = await requireSubmissionReadAccess(ctx, input.submissionId);
      // Only assignment managers get the instructor view of the template.
      const isInstructorAccess = canManageAssignment(
        currentUser,
        scoped.assignment,
      );

      const submission = await ctx.db.submission.findUnique({
        where: { id: input.submissionId, status: "SUBMITTED" },
        include: {
          enrolledUser: true,
          points: true,
        },
      });

      if (!submission) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Submission not found",
        });
      }

      // Merge: hidden/solution come from current template (so instructor
      // edits propagate); visible files come from the submission.
      let initialFiles: unknown = null;
      const locRow = await ctx.db.attachment.findUnique({
        where: { id: submission.attachmentId },
        select: locatorSelect,
      });
      if (locRow) {
        const loc = locatorFrom(locRow);
        const submissionFiles = await readSubmission(loc, submission.id);
        const template = (await readSandpackTemplate(
          loc,
        )) as SandpackTemplate | null;

        const audience: "student" | "instructor" = isInstructorAccess
          ? "instructor"
          : "student";
        if (template) {
          initialFiles = mergeForAudience(
            template,
            submissionFiles,
            audience,
          ).files;
        } else {
          initialFiles = submissionFiles;
        }
      }

      return {
        submission,
        initialFiles,
      };
    }),

  startWorkspace: protectedProcedure
    .input(
      z.object({
        assignmentId: z.string(),
        provider: z.enum(["LOCAL", "SSH"]).default("LOCAL"),
        serviceConnectionId: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { user } = ctx.session;
      const { assignment, enrollment } =
        await getStudentEnrollmentForAssignment(ctx, input.assignmentId);

      if (input.serviceConnectionId) {
        const connection = await ctx.db.serviceConnection.findFirst({
          where: {
            id: input.serviceConnectionId,
            userId: user.id,
            status: "ACTIVE",
          },
        });
        if (!connection) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Active service connection not found",
          });
        }
      }

      const submittedCount = await ctx.db.submission.count({
        where: {
          attachmentId: input.assignmentId,
          enrolledUserId: enrollment.id,
          status: "SUBMITTED",
        },
      });
      const maxSubmissions = assignment.maxSubmissions ?? 1;
      if (submittedCount >= maxSubmissions) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Maximum submission limit reached",
        });
      }

      const include = {
        artifacts: {
          where: { isLatest: true },
          orderBy: { createdAt: "desc" },
        },
      } as const;
      const workspaceSubmission = await withLock(
        ctx.db,
        ["submission", user.username, input.assignmentId],
        async (tx) =>
          (await tx.submission.findFirst({
            where: {
              attachmentId: input.assignmentId,
              enrolledUserId: enrollment.id,
              status: "IN_PROGRESS",
            },
            include,
          })) ??
          (await tx.submission.create({
            data: {
              attachmentId: input.assignmentId,
              enrolledUserId: enrollment.id,
              status: "IN_PROGRESS",
              data: {
                provider: input.provider,
                startedAt: new Date().toISOString(),
              } as never,
            },
            include,
          })),
      );

      const [config, testCases, starterArtifacts] = await Promise.all([
        ctx.db.assignmentConfig.findUnique({
          where: { assignmentId: input.assignmentId },
        }),
        ctx.db.assignmentTestCase.findMany({
          where: {
            assignmentId: input.assignmentId,
            visibility: "VISIBLE",
          },
          orderBy: { createdAt: "asc" },
        }),
        ctx.db.assignmentArtifact.findMany({
          where: {
            assignmentId: input.assignmentId,
            submissionId: null,
            isLatest: true,
            kind: { in: ["STARTER", "MIGRATION"] },
          },
          orderBy: { createdAt: "desc" },
        }),
      ]);
      const defaults = defaultWorkspaceConfig();

      return {
        submission: workspaceSubmission,
        config: {
          ...defaults,
          ...(config ?? {}),
          previewPorts: config?.previewPorts?.length
            ? config.previewPorts
            : defaults.previewPorts,
          readonlyPaths: config?.readonlyPaths?.length
            ? config.readonlyPaths
            : defaults.readonlyPaths,
        },
        testCases,
        starterArtifacts,
        workspaceToken: signWorkspaceToken({
          assignmentId: input.assignmentId,
          submissionId: workspaceSubmission.id,
          userId: user.id,
        }),
      };
    }),

  saveSnapshot: protectedProcedure
    .input(
      z.object({
        submissionId: z.string(),
        artifact: artifactUploadInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const submission = await requireSubmissionReadAccess(
        ctx,
        input.submissionId,
      );
      if (submission.enrolledUser.username !== ctx.session.user.username) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the enrolled student can save this workspace",
        });
      }
      const objectKey = buildWorkspaceObjectKey({
        assignmentId: submission.attachmentId,
        submissionId: submission.id,
        kind: "AUTOSAVE",
        fileName: input.artifact.fileName,
      });

      await ctx.db.assignmentArtifact.updateMany({
        where: {
          submissionId: submission.id,
          kind: "AUTOSAVE",
          isLatest: true,
        },
        data: { isLatest: false },
      });

      const artifact = await ctx.db.assignmentArtifact.create({
        data: {
          assignmentId: submission.attachmentId,
          submissionId: submission.id,
          kind: "AUTOSAVE",
          bucket: workspaceArtifactBucket,
          objectKey,
          fileName: input.artifact.fileName,
          mimeType: input.artifact.mimeType,
          sizeBytes:
            input.artifact.sizeBytes === undefined
              ? null
              : BigInt(input.artifact.sizeBytes),
          checksum: input.artifact.checksum ?? null,
          manifest: input.artifact.manifest ?? {},
          createdById: ctx.session.user.id,
        },
      });

      const uploadUrl = await getArtifactUploadUrl({
        objectKey,
        mimeType: input.artifact.mimeType,
        checksum: input.artifact.checksum,
      });

      return { artifact, uploadUrl };
    }),

  submitWorkspace: protectedProcedure
    .input(
      z.object({
        assignmentId: z.string().optional(),
        submissionId: z.string().optional(),
        artifact: artifactUploadInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!input.assignmentId && !input.submissionId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "assignmentId or submissionId is required",
        });
      }

      let workspaceSubmission = input.submissionId
        ? await requireSubmissionReadAccess(ctx, input.submissionId)
        : null;

      if (!workspaceSubmission && input.assignmentId) {
        const started = await getStudentEnrollmentForAssignment(
          ctx,
          input.assignmentId,
        );
        const inProgress = await ctx.db.submission.findFirst({
          where: {
            attachmentId: input.assignmentId,
            enrolledUserId: started.enrollment.id,
            status: "IN_PROGRESS",
          },
          include: submissionAccessInclude,
        });
        workspaceSubmission =
          inProgress ??
          (await ctx.db.submission.create({
            data: {
              attachmentId: input.assignmentId,
              enrolledUserId: started.enrollment.id,
              status: "IN_PROGRESS",
            },
            include: submissionAccessInclude,
          }));
      }

      if (!workspaceSubmission) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Submission not found",
        });
      }
      if (
        workspaceSubmission.enrolledUser.username !== ctx.session.user.username
      ) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the enrolled student can submit this workspace",
        });
      }

      const submittedCount = await ctx.db.submission.count({
        where: {
          attachmentId: workspaceSubmission.attachmentId,
          enrolledUserId: workspaceSubmission.enrolledUserId,
          status: "SUBMITTED",
        },
      });
      const maxSubmissions = workspaceSubmission.assignment.maxSubmissions ?? 1;
      if (
        submittedCount >= maxSubmissions &&
        workspaceSubmission.status !== "SUBMITTED"
      ) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Maximum submission limit reached",
        });
      }

      let upload: { artifact: AssignmentArtifact; uploadUrl: string } | null =
        null;

      if (input.artifact) {
        const objectKey = buildWorkspaceObjectKey({
          assignmentId: workspaceSubmission.attachmentId,
          submissionId: workspaceSubmission.id,
          kind: "SUBMISSION",
          fileName: input.artifact.fileName,
        });

        await ctx.db.assignmentArtifact.updateMany({
          where: {
            submissionId: workspaceSubmission.id,
            kind: "SUBMISSION",
            isLatest: true,
          },
          data: { isLatest: false },
        });

        const artifact = await ctx.db.assignmentArtifact.create({
          data: {
            assignmentId: workspaceSubmission.attachmentId,
            submissionId: workspaceSubmission.id,
            kind: "SUBMISSION",
            bucket: workspaceArtifactBucket,
            objectKey,
            fileName: input.artifact.fileName,
            mimeType: input.artifact.mimeType,
            sizeBytes:
              input.artifact.sizeBytes === undefined
                ? null
                : BigInt(input.artifact.sizeBytes),
            checksum: input.artifact.checksum ?? null,
            manifest: input.artifact.manifest ?? {},
            createdById: ctx.session.user.id,
          },
        });
        upload = {
          artifact,
          uploadUrl: await getArtifactUploadUrl({
            objectKey,
            mimeType: input.artifact.mimeType,
            checksum: input.artifact.checksum,
          }),
        };
      }

      const target = workspaceSubmission;
      const { submitted, hiddenCount } = await withLock(
        ctx.db,
        ["submission", ctx.session.user.username, target.attachmentId],
        async (tx) => {
          const [others, current] = await Promise.all([
            tx.submission.count({
              where: {
                attachmentId: target.attachmentId,
                enrolledUserId: target.enrolledUserId,
                status: "SUBMITTED",
                id: { not: target.id },
              },
            }),
            tx.submission.findUniqueOrThrow({
              where: { id: target.id },
              select: { status: true, data: true },
            }),
          ]);
          const isRepeat = current.status === "SUBMITTED";
          if (!isRepeat && others >= maxSubmissions) {
            throw new TRPCError({
              code: "PRECONDITION_FAILED",
              message: "Maximum submission limit reached",
            });
          }

          const submitted = await tx.submission.update({
            where: { id: target.id },
            data: {
              status: "SUBMITTED",
              submissionDate: new Date(),
              data: {
                ...(typeof current.data === "object" &&
                current.data !== null &&
                !Array.isArray(current.data)
                  ? current.data
                  : {}),
                submittedAt: new Date().toISOString(),
              } as never,
            },
          });

          await tx.submissionReview.upsert({
            where: { submissionId: submitted.id },
            create: {
              submissionId: submitted.id,
              assignmentId: submitted.attachmentId,
              status: "NEEDS_REVIEW",
            },
            update: { status: "NEEDS_REVIEW" },
          });

          const [hiddenCount, waitingRuns] = await Promise.all([
            tx.assignmentTestCase.count({
              where: {
                assignmentId: submitted.attachmentId,
                visibility: "HIDDEN",
              },
            }),
            tx.submissionTestRun.count({
              where: { submissionId: submitted.id, status: "QUEUED" },
            }),
          ]);
          if (hiddenCount > 0 && waitingRuns === 0) {
            await tx.submissionTestRun.create({
              data: {
                submissionId: submitted.id,
                assignmentId: submitted.attachmentId,
                provider: "SSH",
                trigger: "official",
                status: "QUEUED",
                hiddenTotal: hiddenCount,
                outputSummary: {
                  trustedRunnerRequired: true,
                  reason:
                    "Hidden tests stay server-side and are not sent to local workspaces.",
                } as never,
              },
            });
          }

          if (!isRepeat) {
            await tx.events.create({
              data: {
                eventCategory: "ASSIGNMENT_SUBMISSION",
                causedById: ctx.session.user.id,
                eventCategoryDataId: submitted.id,
              },
            });
          }
          return { submitted, hiddenCount };
        },
      );

      recordAct(ctx.db, {
        type: "submission.submitted",
        submissionId: submitted.id,
      });
      return {
        submission: submitted,
        upload,
        officialRunQueued: hiddenCount > 0,
      };
    }),

  confirmWorkspaceArtifactUpload: protectedProcedure
    .input(
      z.object({
        artifactId: z.string(),
        checksum: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const artifact = await ctx.db.assignmentArtifact.findUnique({
        where: { id: input.artifactId },
        include: { submission: true },
      });

      if (!artifact) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Artifact not found",
        });
      }
      if (artifact.submissionId) {
        await requireSubmissionReadAccess(ctx, artifact.submissionId);
      } else if (artifact.assignmentId) {
        await requireAssignmentReadAccess(ctx, artifact.assignmentId);
      }

      const updated = await ctx.db.assignmentArtifact.update({
        where: { id: artifact.id },
        data: {
          status: "STORED",
          uploadedAt: new Date(),
          checksum: input.checksum ?? artifact.checksum,
        },
      });

      return updated;
    }),

  getWorkspaceArtifactDownloadUrl: protectedProcedure
    .input(z.object({ artifactId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const artifact = await ctx.db.assignmentArtifact.findUnique({
        where: { id: input.artifactId },
      });
      if (!artifact) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Artifact not found",
        });
      }
      if (artifact.submissionId) {
        await requireSubmissionReadAccess(ctx, artifact.submissionId);
      } else if (artifact.assignmentId) {
        await requireAssignmentReadAccess(ctx, artifact.assignmentId);
      }

      const signedUrl = await getArtifactDownloadUrl({
        objectKey: artifact.objectKey,
      });

      return { signedUrl };
    }),
});
