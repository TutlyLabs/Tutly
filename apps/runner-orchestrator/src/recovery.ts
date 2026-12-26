import { db } from "./db.js";
import { logger } from "./logger.js";

const RETRY_MARKER = "retrying after interrupted run";
const SWEEP_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// Interrupted runs get one retry; a second interruption is final.
export async function requeueOrFail(where: {
  id?: string;
  startedAt?: { lt: Date };
}): Promise<void> {
  const retried = await db.submissionTestRun.updateMany({
    where: {
      ...where,
      status: "RUNNING",
      OR: [{ errorMessage: null }, { errorMessage: { not: RETRY_MARKER } }],
    },
    data: { status: "QUEUED", startedAt: null, errorMessage: RETRY_MARKER },
  });
  const failed = await db.submissionTestRun.updateMany({
    where: { ...where, status: "RUNNING", errorMessage: RETRY_MARKER },
    data: {
      status: "ERROR",
      errorMessage: "runner interrupted twice",
      completedAt: new Date(),
    },
  });
  if (retried.count > 0 || failed.count > 0) {
    logger.warn(
      { requeued: retried.count, failed: failed.count },
      "recovered interrupted runs",
    );
  }
}

// The database is the source of truth: anything QUEUED gets picked up, even if
// the enqueue call from the web app was lost.
export async function sweepQueued({
  isTracked,
  add,
}: {
  isTracked: (_testRunId: string) => boolean;
  add: (_testRunId: string) => Promise<void>;
}): Promise<void> {
  const rows = await db.submissionTestRun.findMany({
    where: {
      status: "QUEUED",
      createdAt: { gt: new Date(Date.now() - SWEEP_WINDOW_MS) },
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  let added = 0;
  for (const row of rows) {
    if (!isTracked(row.id)) {
      await add(row.id);
      added++;
    }
  }
  if (added > 0) logger.info({ added }, "swept queued runs");
}
