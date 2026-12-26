import { TRPCError } from "@trpc/server";

import type { AssignmentArtifactKind } from "@tutly/db/browser";

import type { TRPCContext } from "../trpc";
import {
  canManageAssignment,
  requireAssignmentManageAccess,
  requireAssignmentReadAccess,
  requireSubmissionReadAccess,
} from "./authorization";

/** Template columns that list and detail responses never need. */
export const templateColumns = {
  hiddenTestFiles: true,
  sandboxTemplate: true,
} as const;

/** The client only asks whether a template exists, so that is all it gets. */
export function withoutTemplateFiles<
  T extends { sandboxTemplate?: unknown; hiddenTestFiles?: unknown },
>(assignment: T) {
  return {
    ...assignment,
    sandboxTemplate: assignment.sandboxTemplate == null ? null : "",
    hiddenTestFiles: null,
  };
}

/** The editor writes this one by itself. */
const EDITOR_FILE = "/package.json";

const withoutSpaces = (code: string) => code.replace(/\s+/g, "");

/** True when nothing but spacing differs from what the student was given. */
export const isUntouched = (
  files: Record<string, string>,
  starter: Record<string, string>,
): boolean =>
  Object.entries(files).every(([path, code]) => {
    if (path === EDITOR_FILE) return true;
    const given = starter[path];
    return given !== undefined && withoutSpaces(given) === withoutSpaces(code);
  });

interface Artifact {
  assignmentId: string | null;
  submissionId: string | null;
  createdById: string | null;
  kind: AssignmentArtifactKind;
}

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Artifact not found" });

/** Whoever started an upload finishes it; assignment managers may step in. */
export async function requireArtifactUploadAccess(
  ctx: TRPCContext,
  artifact: Artifact,
) {
  if (artifact.createdById && artifact.createdById === ctx.session?.user?.id) {
    return;
  }
  if (!artifact.assignmentId) throw notFound();
  await requireAssignmentManageAccess(ctx, artifact.assignmentId);
}

const PROJECT_FILES = new Set<AssignmentArtifactKind>([
  "STARTER",
  "MIGRATION",
  "AUTOSAVE",
  "SUBMISSION",
]);

/** Project files follow read access; reports and logs are for reviewers. */
export async function requireArtifactReadAccess(
  ctx: TRPCContext,
  artifact: Artifact,
) {
  const user = ctx.session!.user!;
  const isProjectFile = PROJECT_FILES.has(artifact.kind);

  if (artifact.submissionId) {
    const submission = await requireSubmissionReadAccess(
      ctx,
      artifact.submissionId,
    );
    const isReviewer =
      canManageAssignment(user, submission.assignment) ||
      submission.enrolledUser.mentorUsername === user.username;
    if (!isProjectFile && !isReviewer) throw notFound();
    return;
  }
  if (!artifact.assignmentId) throw notFound();
  if (isProjectFile) {
    await requireAssignmentReadAccess(ctx, artifact.assignmentId);
  } else {
    await requireAssignmentManageAccess(ctx, artifact.assignmentId);
  }
}

/**
 * Server-set trigger for a student's own run. Set here, never from the request,
 * so a self-reported run cannot be stored as if an official one, and staff
 * views can leave these out. Official runs use their own triggers.
 */
export const SELF_REPORTED_TEST_TRIGGER = "student-visible";

/** Points come from the assignment's own test cases, never from the report. */
export function trustedTestResults<
  T extends { testCaseId?: string; points?: number },
>(results: T[], cases: { id: string }[]) {
  const known = new Set(cases.map((testCase) => testCase.id));
  const seen = new Set<string>();
  return results
    .map((result) => ({ ...result, points: undefined }))
    .filter(({ testCaseId }) => {
      if (testCaseId === undefined) return true;
      if (!known.has(testCaseId) || seen.has(testCaseId)) return false;
      seen.add(testCaseId);
      return true;
    });
}
