import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/server/auth";
import { temporaryPasswordBlock } from "@/lib/auth/temporary-password-gate";
import { db } from "@tutly/db";
import { createLogger } from "@tutly/logger";
import { giteaClient } from "@/lib/gitea";
import { withRequestContext } from "@/lib/request-context";

/**
 * Tutly FS API - Provides file system operations for Git repositories
 * Endpoints:
 * - GET /api/fsrelay/contents?assignmentId=...&path=...&ref=...&type=TEMPLATE
 */

const logger = createLogger("web:api:fsrelay");

export const dynamic = "force-dynamic";

async function handleGet(req: NextRequest) {
  const session = await auth.api.getSession({
    headers: req.headers,
  });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const passwordBlock = temporaryPasswordBlock(session);
  if (passwordBlock) return passwordBlock;

  const searchParams = req.nextUrl.searchParams;
  const operation = searchParams.get("operation");
  const assignmentId = searchParams.get("assignmentId");

  if (!assignmentId) {
    return NextResponse.json(
      { error: "assignmentId required" },
      { status: 400 },
    );
  }

  //  Fetch assignment and check enrollment
  const assignment = await db.attachment.findUnique({
    where: { id: assignmentId },
    select: {
      gitTemplateRepo: true,
      courseId: true,
      course: {
        include: {
          enrolledUsers: {
            where: {
              user: {
                role: "INSTRUCTOR",
              },
            },
          },
        },
      },
    },
  });

  if (!assignment) {
    return NextResponse.json(
      { error: "Assignment not found" },
      { status: 404 },
    );
  }

  const courseId = assignment.courseId;
  if (!courseId) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  // Check if user has access to this course
  const enrollment = await db.enrolledUsers.findFirst({
    where: {
      username: session.user.username,
      courseId: courseId,
    },
  });

  if (!enrollment) {
    return NextResponse.json(
      { error: "Not enrolled in this course" },
      { status: 403 },
    );
  }

  let repoPath: string | null = null;

  // Check if user is enrolled as instructor
  const isInstructor =
    assignment.course?.enrolledUsers?.some(
      (enrolled) => enrolled.username === session.user.username,
    ) || false;

  if (isInstructor) {
    // Instructor gets template repo
    repoPath = assignment.gitTemplateRepo;
  } else {
    // Student gets their submission repo
    const submission = await db.submission.findFirst({
      where: {
        assignment: {
          id: assignmentId,
        },
        enrolledUser: {
          user: {
            id: session.user.id,
          },
        },
      },
      select: { gitRepoPath: true },
      orderBy: { createdAt: "desc" },
    });
    repoPath = submission?.gitRepoPath || null;
  }

  if (!repoPath) {
    return NextResponse.json(
      {
        error: isInstructor
          ? "Template repository not found"
          : "No submission found",
      },
      { status: 404 },
    );
  }

  const [owner, repo] = repoPath.split("/");

  try {
    switch (operation) {
      case "contents": {
        const path = searchParams.get("path") || "";
        const ref = searchParams.get("ref") || "main";
        const contents = await giteaClient.getContents(owner, repo, path, ref);
        return NextResponse.json(contents);
      }

      case "archive": {
        const ref = searchParams.get("ref") || "main";
        const archiveBuffer = await giteaClient.getArchive(owner, repo, ref);
        return new NextResponse(archiveBuffer, {
          headers: {
            "Content-Type": "application/zip",
            "Content-Disposition": `attachment; filename="${repo}-${ref}.zip"`,
          },
        });
      }

      default:
        return NextResponse.json(
          { error: "Invalid operation" },
          { status: 400 },
        );
    }
  } catch (error: any) {
    logger.error(
      { err: error, method: "GET", operation },
      "fs relay request failed",
    );
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: 500 },
    );
  }
}

async function handlePost(request: NextRequest) {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const passwordBlock = temporaryPasswordBlock(session);
  if (passwordBlock) return passwordBlock;

  const searchParams = request.nextUrl.searchParams;
  const operation = searchParams.get("operation");
  const assignmentId = searchParams.get("assignmentId");

  if (!assignmentId) {
    return NextResponse.json(
      { error: "Missing assignmentId" },
      { status: 400 },
    );
  }

  const assignment = await db.attachment.findUnique({
    where: { id: assignmentId },
    select: {
      gitTemplateRepo: true,
      courseId: true,
      course: {
        include: {
          enrolledUsers: {
            where: {
              user: {
                role: "INSTRUCTOR",
              },
            },
          },
        },
      },
    },
  });

  if (!assignment) {
    return NextResponse.json(
      { error: "Assignment not found" },
      { status: 404 },
    );
  }

  const courseId = assignment.courseId;
  if (!courseId) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  // Check if user has access to this course
  const enrollment = await db.enrolledUsers.findFirst({
    where: {
      username: session.user.username,
      courseId: courseId,
    },
  });

  if (!enrollment) {
    return NextResponse.json(
      { error: "Not enrolled in this course" },
      { status: 403 },
    );
  }

  let repoPath: string | null = null;

  const isInstructor =
    assignment.course?.enrolledUsers?.some(
      (enrolled) => enrolled.username === session.user.username,
    ) || false;

  if (isInstructor) {
    repoPath = assignment.gitTemplateRepo;
  } else {
    const submission = await db.submission.findFirst({
      where: {
        attachmentId: assignmentId,
        enrolledUserId: session.user.id,
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        gitRepoPath: true,
      },
    });

    repoPath = submission?.gitRepoPath || null;
  }

  if (!repoPath) {
    return NextResponse.json(
      { error: "Repository not found" },
      { status: 404 },
    );
  }

  const [owner, repo] = repoPath.split("/");

  try {
    switch (operation) {
      case "commit": {
        const body = await request.json();
        const { files, message } = body;

        if (!files || !message) {
          return NextResponse.json(
            { error: "Missing files or message" },
            { status: 400 },
          );
        }

        const author = {
          name: session.user.name || session.user.username,
          email: session.user.email || `${session.user.username}@tutly.local`,
        };

        const results = await giteaClient.createCommit(
          owner,
          repo,
          "main",
          message,
          files,
          author,
        );

        return NextResponse.json({ results });
      }

      default:
        return NextResponse.json(
          { error: "Invalid operation" },
          { status: 400 },
        );
    }
  } catch (error: any) {
    logger.error(
      { err: error, method: "POST", operation },
      "fs relay request failed",
    );
    return NextResponse.json(
      { error: error.message || "Internal server error" },
      { status: error.status || 500 },
    );
  }
}

export const GET = withRequestContext(handleGet);
export const POST = withRequestContext(handlePost);
