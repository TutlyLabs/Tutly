import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/browser";

import type { Transaction } from "./idempotency";
import { withLock } from "./idempotency";

/**
 * Creates a submitted submission unless the student has used up the allowed
 * number, counting safely when two requests arrive together. A row with the
 * same id means this is a repeat, and is returned as it is.
 */
export function createSubmissionWithinLimit<T = null>(
  db: Db,
  input: {
    username: string;
    data: Prisma.submissionUncheckedCreateInput;
  },
  afterCreate?: (
    tx: Transaction,
    submission: { id: string; attachmentId: string },
    assignment: { submissionMode: string },
  ) => Promise<T>,
) {
  const { attachmentId, id } = input.data;

  return withLock(
    db,
    ["submission", input.username, attachmentId],
    async (tx) => {
      if (id) {
        const existing = await tx.submission.findUnique({ where: { id } });
        if (existing) {
          return { submission: existing, repeated: true, extra: null };
        }
      }

      const assignment = await tx.attachment.findUniqueOrThrow({
        where: { id: attachmentId },
        select: { maxSubmissions: true, submissionMode: true },
      });
      const submitted = await tx.submission.count({
        where: {
          attachmentId,
          enrolledUser: { username: input.username },
          status: "SUBMITTED",
        },
      });
      if (submitted >= (assignment.maxSubmissions ?? 1)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Maximum submission limit reached",
        });
      }

      const submission = await tx.submission.create({
        data: { ...input.data, status: "SUBMITTED" },
      });
      const extra = afterCreate
        ? await afterCreate(tx, submission, assignment)
        : null;
      return { submission, repeated: false, extra };
    },
  );
}

/**
 * The submission's waiting test run, or a new one. A run that has already
 * started does not count, because the tests may have changed since.
 */
export async function queueTestRun(
  tx: Transaction,
  input: {
    submissionId: string;
    assignmentId: string;
    trigger: string;
    userId: string;
  },
) {
  const waiting = await tx.submissionTestRun.findFirst({
    where: { submissionId: input.submissionId, status: "QUEUED" },
  });
  if (waiting) return waiting;

  const previous = await tx.submissionTestRun.count({
    where: { submissionId: input.submissionId },
  });
  const run = await tx.submissionTestRun.create({
    data: {
      submissionId: input.submissionId,
      assignmentId: input.assignmentId,
      provider: "LOCAL",
      trigger: input.trigger,
      status: "QUEUED",
      attempt: previous + 1,
      triggeredByUserId: input.userId,
      outputSummary: { queued: true },
    },
  });
  await tx.submissionReview.upsert({
    where: { submissionId: input.submissionId },
    create: {
      submissionId: input.submissionId,
      assignmentId: input.assignmentId,
      status: "NEEDS_REVIEW",
      testRunId: run.id,
    },
    update: { status: "NEEDS_REVIEW", testRunId: run.id },
  });
  return run;
}

/** Whoever agreed to share the feedback agreed to the old text only. */
export function feedbackChange(
  before: { overallFeedback: string | null },
  feedback: string | null,
) {
  return feedback === before.overallFeedback
    ? {}
    : { overallFeedback: feedback, feedbackSharedById: null };
}
