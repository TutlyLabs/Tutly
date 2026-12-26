import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/server/auth";
import { temporaryPasswordBlock } from "@/lib/auth/temporary-password-gate";
import { recordAct } from "@tutly/api/lib/engagement/record-act";
import {
  rateLimitResponse,
  REPOSITORY_UPLOAD_LIMIT,
} from "@tutly/api/lib/rate-limit";
import { db } from "@tutly/db";
import { createLogger } from "@tutly/logger";
import { commitAndPushZip } from "@/lib/git-operations";
import { withRequestContext } from "@/lib/request-context";

const logger = createLogger("web:api:git");

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

async function handlePost(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: req.headers });
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const passwordBlock = temporaryPasswordBlock(session);
    if (passwordBlock) return passwordBlock;

    const limited = await rateLimitResponse(
      REPOSITORY_UPLOAD_LIMIT,
      session.user.id,
    );
    if (limited) return limited;

    const formData = await req.formData();
    const action = (formData.get("action") as string) || "SUBMIT";
    const assignmentId = formData.get("assignmentId") as string;
    const file = formData.get("file") as File;

    if (!assignmentId || !file) {
      return NextResponse.json(
        { error: "Missing assignmentId or file" },
        { status: 400 },
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "File is too large" }, { status: 413 });
    }

    const target = await db.attachment.findUnique({
      where: { id: assignmentId, attachmentType: { not: "TEST" } },
      select: { courseId: true },
    });
    if (!target?.courseId) {
      return NextResponse.json(
        { error: "Assignment not found" },
        { status: 404 },
      );
    }

    // 1. Get Submission Repo Info
    const enrolledUser = await db.enrolledUsers.findFirst({
      where: {
        username: session.user.username,
        courseId: target.courseId,
      },
      include: {
        user: true,
      },
    });

    if (!enrolledUser) {
      return NextResponse.json(
        { error: "User not enrolled in course" },
        { status: 403 },
      );
    }

    const submission = await db.submission.findFirst({
      where: {
        attachmentId: assignmentId,
        enrolledUserId: enrolledUser.id,
      },
    });

    let gitRepoPath = submission?.gitRepoPath;

    // INSTRUCTOR OVERRIDE: If instructor/admin, use template repo
    if (
      enrolledUser.user.role === "INSTRUCTOR" ||
      enrolledUser.user.role === "ADMIN"
    ) {
      const attachment = await db.attachment.findUnique({
        where: { id: assignmentId },
      });
      if (attachment?.gitTemplateRepo) {
        gitRepoPath = attachment.gitTemplateRepo;
      }
    }

    if (!gitRepoPath) {
      return NextResponse.json(
        { error: "Repository not found" },
        { status: 404 },
      );
    }

    // Block updates if already submitted (unless instructor override)
    const isInstructor =
      enrolledUser.user.role === "INSTRUCTOR" ||
      enrolledUser.user.role === "ADMIN";

    if (!isInstructor && submission?.status === "SUBMITTED") {
      return NextResponse.json(
        {
          error:
            "Assignment already submitted. You cannot make further changes.",
        },
        { status: 403 },
      );
    }

    // 2. Get file buffer
    const arrayBuffer = await file.arrayBuffer();
    const zipBuffer = Buffer.from(arrayBuffer);

    // 3. Commit and push using git commands
    const [owner, repo] = gitRepoPath.split("/");

    const result = await commitAndPushZip(
      zipBuffer,
      owner,
      repo,
      action === "SUBMIT" ? "Submission upload via CLI" : "Save via CLI",
      {
        name: session.user.name || session.user.username,
        email: session.user.email || `${session.user.username}@tutly.in`,
      },
      {
        checkReadonly: !isInstructor,
      },
    );

    const updatedCount = result.filesProcessed;

    // Update submission status only if action is SUBMIT and it's a student submission
    if (action === "SUBMIT" && submission) {
      await db.submission.update({
        where: { id: submission.id },
        data: {
          status: "SUBMITTED",
          submissionDate: new Date(),
        },
      });
      recordAct(db, {
        type: "submission.submitted",
        submissionId: submission.id,
      });
    }

    return NextResponse.json({
      success: true,
      submissionId: submission?.id,
      filesProcessed: updatedCount,
    });
  } catch (error) {
    logger.error({ err: error }, "git upload failed");
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export const POST = withRequestContext(handlePost);
