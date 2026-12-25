import { flushTelemetry } from "./telemetry.js";

import { timingSafeEqual } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";

import express from "express";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import {
  getRequestContext,
  REQUEST_ID_HEADER,
  resolveRequestId,
  runWithRequestContext,
} from "@tutly/logger";

import { createHealth, pingDatabase } from "@tutly/db/health";
import { captureTrace, withCallerTrace } from "@tutly/telemetry/job";

import { db } from "./db.js";
import { env } from "./env.js";
import { logger } from "./logger.js";
import { connection, enqueueVideoJob, startWorker, videoQueue } from "./queue.js";
import { startWatchdog, stopWatchdog } from "./watchdog.js";

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

// Clean any stale temp directories left over from killed jobs before we start.
await rm(env.WORK_DIR, { recursive: true, force: true }).catch(() => undefined);
await mkdir(env.WORK_DIR, { recursive: true }).catch(() => undefined);
logger.info("work dir reset");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use((req, _res, next) => {
  const requestId = resolveRequestId(req.header(REQUEST_ID_HEADER));
  withCallerTrace(req.headers, () =>
    runWithRequestContext({ requestId }, next),
  );
});

function checkSecret(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  const got = req.header("x-worker-secret");
  if (typeof got !== "string" || !safeEqual(got, env.WORKER_SECRET)) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  next();
}

function basicAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  const header = req.header("authorization");
  if (header?.startsWith("Basic ")) {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const [, password] = decoded.split(":");
    if (password && safeEqual(password, env.WORKER_SECRET)) {
      next();
      return;
    }
  }
  res.set("WWW-Authenticate", 'Basic realm="tutly-video-worker"');
  res.status(401).send("Authentication required");
}

const bullAdapter = new ExpressAdapter();
bullAdapter.setBasePath("/admin/queues");
createBullBoard({
  queues: [new BullMQAdapter(videoQueue)],
  serverAdapter: bullAdapter,
});
app.use("/admin/queues", basicAuth, bullAdapter.getRouter());

let draining = false;

const health = createHealth({
  checks: {
    database: () => pingDatabase(db),
    redis: () => connection.ping(),
  },
  isDraining: () => draining,
  onFailure: (check, err) => logger.error({ check, err }, "readiness check failed"),
});

app.get("/health/live", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/health/ready", async (_req, res) => {
  const { ok, status, checks } = await health.ready();
  res.status(ok ? 200 : 503).json({ status, checks });
});

app.get("/health", async (_req, res) => {
  const counts = await videoQueue.getJobCounts(
    "waiting",
    "active",
    "completed",
    "failed",
    "delayed",
  );
  res.json({ ok: true, queue: counts });
});

app.post("/enqueue", checkSecret, async (req, res) => {
  const { videoId, rawObjectKey } = req.body ?? {};
  if (typeof videoId !== "string" || typeof rawObjectKey !== "string") {
    res.status(400).json({ error: "videoId + rawObjectKey required" });
    return;
  }
  try {
    const jobId = await enqueueVideoJob({
      videoId,
      rawObjectKey,
      requestId: getRequestContext().requestId,
      trace: captureTrace(),
    });
    logger.info({ videoId, jobId }, "enqueued job");
    res.json({ ok: true, jobId });
  } catch (e) {
    logger.error({ err: e, videoId }, "enqueue failed");
    res.status(500).json({ error: "enqueue failed" });
  }
});

const worker = startWorker();
startWatchdog();

const server = app.listen(env.PORT, () => {
  logger.info("video-worker http listening");
});

async function shutdown() {
  if (draining) return;
  draining = true;
  logger.info("shutting down…");
  stopWatchdog();
  // Enqueue stays open meanwhile: accepted jobs are already safe in Redis.
  await worker.close();
  await new Promise((resolve) => server.close(resolve));
  await Promise.allSettled([db.$disconnect(), connection.quit()]);
  await flushTelemetry();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
