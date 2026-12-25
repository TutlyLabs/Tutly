import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
  canManageAssignment,
  requireAssignmentManageAccess,
  requireSubmissionReadAccess,
} from "../lib/authorization";
import { withLock } from "../lib/idempotency";
import { enqueueTestRun, enqueueTestRunBatch } from "../lib/runner-client";
import {
  canReplaceTestScore,
  isReviewSettled,
  trustedTestResults,
} from "../lib/submission-rules";
import { queueTestRun } from "../lib/submission-writes";
import { scoreReportedResults } from "../lib/test-run-scoring";
import { projectTestRunForViewer } from "../lib/test-visibility";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const reportedTestSchema = z.object({
  testCaseId: z.string().optional(),
  title: z.string(),
  visibility: z.enum(["VISIBLE", "HIDDEN"]).default("VISIBLE"),
  passed: z.boolean(),
  points: z.number().int().min(0).optional(),
  durationMs: z.number().int().min(0).optional(),
  output: z.string().optional(),
  error: z.string().optional(),
  metadata: z.any().optional(),
});

export const testRunsRouter = createTRPCRouter({
  runVisible: protectedProcedure
    .input(
      z.object({
        submissionId: z.string(),
        provider: z.enum(["LOCAL", "SSH"]).default("LOCAL"),
        serviceConnectionId: z.string().optional(),
        trigger: z.string().default("student-visible"),
        logsArtifactId: z.string().optional(),
        reportArtifactId: z.string().optional(),
        results: z.array(reportedTestSchema).default([]),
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
          message: "Only the enrolled student can report tests",
        });
      }
      if (input.serviceConnectionId) {
        const owned = await ctx.db.serviceConnection.count({
          where: { id: input.serviceConnectionId, userId: ctx.session.user.id },
        });
        if (owned === 0) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Service connection not found",
          });
        }
      }
      const artifactIds = [
        ...new Set(
          [input.logsArtifactId, input.reportArtifactId].filter(
            (id): id is string => Boolean(id),
          ),
        ),
      ];
      if (artifactIds.length > 0) {
        const found = await ctx.db.assignmentArtifact.count({
          where: { id: { in: artifactIds }, submissionId: submission.id },
        });
        if (found !== artifactIds.length) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Artifact not found",
          });
        }
      }
      const visibleResults = input.results.filter(
        (result) => result.visibility !== "HIDDEN",
      );

      if (visibleResults.length !== input.results.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Hidden test results must be recorded by a trusted runner.",
        });
      }

      const [visibleCases, hiddenCount] = await Promise.all([
        ctx.db.assignmentTestCase.findMany({
          where: {
            assignmentId: submission.attachmentId,
            visibility: "VISIBLE",
          },
          select: { id: true, points: true },
        }),
        ctx.db.assignmentTestCase.count({
          where: {
            assignmentId: submission.attachmentId,
            visibility: "HIDDEN",
          },
        }),
      ]);

      const reported = scoreReportedResults(
        trustedTestResults(visibleResults, visibleCases),
        visibleCases,
      );
      const score = {
        ...reported,
        score: Math.min(reported.score, reported.maxScore),
      };
      const [existingPoint, existingReview] = await Promise.all([
        ctx.db.point.findUnique({
          where: {
            submissionId_category: {
              submissionId: submission.id,
              category: "TESTS",
            },
          },
          select: { source: true },
        }),
        ctx.db.submissionReview.findUnique({
          where: { submissionId: submission.id },
          select: { status: true },
        }),
      ]);
      const status = score.score >= score.maxScore ? "PASSED" : "FAILED";
      const completedAt = new Date();

      const run = await ctx.db.submissionTestRun.create({
        data: {
          submissionId: submission.id,
          assignmentId: submission.attachmentId,
          serviceConnectionId: input.serviceConnectionId ?? null,
          provider: input.provider,
          trigger: input.trigger,
          status,
          visiblePassed: score.passed,
          visibleTotal: score.total,
          hiddenPassed: 0,
          hiddenTotal: hiddenCount,
          score: score.score,
          maxScore: score.maxScore,
          outputSummary: {
            results: score.normalized,
            source: "visible-agent",
          } as never,
          logsArtifactId: input.logsArtifactId ?? null,
          reportArtifactId: input.reportArtifactId ?? null,
          startedAt: completedAt,
          completedAt,
        },
      });

      if (!canReplaceTestScore(existingPoint) || isReviewSettled(existingReview)) {
        return run;
      }

      await ctx.db.point.upsert({
        where: {
          submissionId_category: {
            submissionId: submission.id,
            category: "TESTS",
          },
        },
        create: {
          submissionId: submission.id,
          category: "TESTS",
          score: score.score,
          maxScore: score.maxScore,
          source: "tests",
          testRunId: run.id,
          feedback:
            status === "PASSED"
              ? "Visible tests passed."
              : "Visible tests need attention.",
          metadata: {
            trigger: input.trigger,
            provider: input.provider,
          } as never,
        },
        update: {
          score: score.score,
          maxScore: score.maxScore,
          source: "tests",
          testRunId: run.id,
          feedback:
            status === "PASSED"
              ? "Visible tests passed."
              : "Visible tests need attention.",
          metadata: {
            trigger: input.trigger,
            provider: input.provider,
          } as never,
        },
      });

      const reviewStatus =
        hiddenCount > 0
          ? "NEEDS_REVIEW"
          : status === "PASSED"
            ? "AUTO_SCORED"
            : "NEEDS_REVIEW";

      await ctx.db.submissionReview.upsert({
        where: { submissionId: submission.id },
        create: {
          submissionId: submission.id,
          assignmentId: submission.attachmentId,
          status: reviewStatus,
          autoScore: score.score,
          maxScore: score.maxScore,
          testRunId: run.id,
        },
        update: {
          status: reviewStatus,
          autoScore: score.score,
          maxScore: score.maxScore,
          testRunId: run.id,
        },
      });

      return run;
    }),

  enqueueOfficial: protectedProcedure
    .input(
      z.object({
        submissionId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const submission = await requireSubmissionReadAccess(
        ctx,
        input.submissionId,
      );
      const user = ctx.session?.user;
      if (!user || !canManageAssignment(user, submission.assignment)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only instructors can rerun tests",
        });
      }

      const run = await withLock(ctx.db, ["test-run", submission.id], (tx) =>
        queueTestRun(tx, {
          submissionId: submission.id,
          assignmentId: submission.attachmentId,
          trigger: "instructor-rerun",
          userId: user.id,
        }),
      );

      void enqueueTestRun(run.id);

      return run;
    }),

  rerunAllForAssignment: protectedProcedure
    .input(z.object({ assignmentId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const assignment = await requireAssignmentManageAccess(
        ctx,
        input.assignmentId,
      );
      const user = ctx.session.user;

      const runIds = await withLock(
        ctx.db,
        ["rerun-all", assignment.id],
        async (tx) => {
          const recentBulk = await tx.submissionTestRun.count({
            where: {
              assignmentId: assignment.id,
              trigger: "rerun-all",
              createdAt: { gt: new Date(Date.now() - 5 * 60 * 1000) },
            },
          });
          if (recentBulk > 0) {
            throw new TRPCError({
              code: "TOO_MANY_REQUESTS",
              message:
                "A bulk rerun was triggered for this assignment in the last 5 minutes",
            });
          }

          const submissions = await tx.submission.findMany({
            where: { attachmentId: assignment.id },
            select: { id: true, _count: { select: { testRuns: true } } },
          });
          const runs = submissions.map((submission) => ({
            id: randomUUID(),
            submissionId: submission.id,
            assignmentId: assignment.id,
            provider: "LOCAL" as const,
            trigger: "rerun-all",
            status: "QUEUED" as const,
            attempt: submission._count.testRuns + 1,
            triggeredByUserId: user.id,
            outputSummary: { queued: true },
          }));
          await tx.submissionTestRun.createMany({ data: runs });
          return runs.map((run) => run.id);
        },
      );

      if (runIds.length > 0) void enqueueTestRunBatch(runIds);

      return { count: runIds.length };
    }),

  getForSubmission: protectedProcedure
    .input(z.object({ submissionId: z.string() }))
    .query(async ({ ctx, input }) => {
      const submission = await requireSubmissionReadAccess(
        ctx,
        input.submissionId,
      );
      const runs = await ctx.db.submissionTestRun.findMany({
        where: { submissionId: submission.id },
        orderBy: { createdAt: "desc" },
      });

      const user = ctx.session.user;
      const isOwner = submission.enrolledUser.username === user.username;
      const projected = runs.map((run) =>
        projectTestRunForViewer(
          run,
          { dueDate: submission.assignment.dueDate ?? null },
          { role: user.role, isOwnerOfSubmission: isOwner },
        ),
      );

      return projected;
    }),
});
