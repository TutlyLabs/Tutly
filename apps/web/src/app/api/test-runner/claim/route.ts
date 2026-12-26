import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";

import { db } from "@tutly/db";
import { readSandpackTemplate, readSubmission } from "@tutly/storage";

import { runOfHandIn } from "@tutly/api/lib/exercises/hand-in";
import { locatorFrom, locatorSelect } from "@tutly/api/lib/storage-locator";
import {
  mergeForAudience,
  projectsForRunner,
  type SandpackTemplate,
} from "@tutly/api/lib/template-policy";
import { withRequestContext } from "@/lib/request-context";

function checkSecret(req: NextRequest): boolean {
  const provided = req.headers.get("x-service-token") ?? "";
  const expected = process.env.TEST_RUNNER_SECRET ?? "";
  if (!expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function handlePost(req: NextRequest) {
  if (!checkSecret(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { testRunId?: unknown; peek?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (typeof body.testRunId !== "string") {
    return NextResponse.json({ error: "testRunId required" }, { status: 400 });
  }

  // A look at an earlier run, to compare runner versions. Changes nothing.
  const isPeek = body.peek === true;
  if (!isPeek) {
    const claim = await db.submissionTestRun.updateMany({
      where: { id: body.testRunId, status: "QUEUED" },
      data: { status: "RUNNING", startedAt: new Date() },
    });
    if (claim.count === 0) return NextResponse.json({ claimed: false });
  }

  const run = await db.submissionTestRun.findUnique({
    where: { id: body.testRunId },
    select: {
      id: true,
      submissionId: true,
      assignmentId: true,
      outputSummary: true,
      submission: { select: { id: true, attachmentId: true } },
      assignment: { select: { ...locatorSelect, submissionMode: true } },
    },
  });

  if (!run) {
    return NextResponse.json({ claimed: false });
  }

  if (run.assignment.submissionMode === "CODE") {
    const codeRun = await runOfHandIn(db, run);
    return NextResponse.json({ claimed: true, run: { id: run.id, codeRun } });
  }

  const locator = locatorFrom(run.assignment);
  const [submissionFiles, template] = await Promise.all([
    readSubmission(locator, run.submission.id),
    readSandpackTemplate(locator),
  ]);

  // Runner sees full template + submission overrides on visible paths.
  const mergedTemplate = template
    ? mergeForAudience(template as SandpackTemplate, submissionFiles, "runner")
    : null;
  const mergedFiles = mergedTemplate?.files ?? submissionFiles ?? {};
  const projects = template
    ? projectsForRunner(template as SandpackTemplate, submissionFiles)
    : { visible: { files: mergedFiles }, hidden: null };

  return NextResponse.json({
    claimed: !isPeek,
    run: {
      id: run.id,
      submissionId: run.submissionId,
      assignmentId: run.assignmentId,
      projects,
      // Runners before the separate run of hidden tests read the rest.
      submission: {
        id: run.submission.id,
        attachmentId: run.submission.attachmentId,
        data: mergedFiles,
      },
      assignment: {
        id: run.assignment.id,
        sandboxTemplate: mergedTemplate
          ? Buffer.from(JSON.stringify(mergedTemplate), "utf-8").toString(
              "base64",
            )
          : null,
      },
    },
  });
}

export const POST = withRequestContext(handlePost);
