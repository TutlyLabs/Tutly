import { flushTelemetry } from "./telemetry.js";

import { spawn } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import express from "express";

import {
  REQUEST_ID_HEADER,
  resolveRequestId,
  runWithRequestContext,
} from "@tutly/logger";

import { dashboardHtml, getDashboardState } from "./dashboard.js";
import { db } from "./db.js";
import { env } from "./env.js";
import { logger } from "./logger.js";
import {
  drainQueue,
  enqueue,
  getQueueSnapshot,
  isDraining,
  isTracked,
} from "./queue.js";
import { requeueOrFail, sweepQueued } from "./recovery.js";
import { ensureRunnerImage, killOrphanRunners } from "./containers.js";
import { isCodeHandIn, runHandIn } from "./code/hand-in.js";
import { createLane } from "./code/lane.js";
import { findLanguages } from "./code/languages.js";
import { coolDown } from "./code/pool.js";
import { codeRoutes } from "./code/routes.js";
import { runCode } from "./code/run-code.js";
import { createHealth, pingDatabase } from "@tutly/db/health";
import { withCallerTrace } from "@tutly/telemetry/job";

function pullRunnerImage(): Promise<void> {
  return new Promise((resolve) => {
    logger.info("pulling browser image");
    const child = spawn("docker", ["pull", env.BROWSER_IMAGE], {
      stdio: "pipe",
    });
    let stderr = "";
    child.stderr?.on("data", (c: Buffer) => {
      stderr += c.toString();
    });
    child.on("exit", (code) => {
      if (code === 0) {
        logger.info("browser image pull complete");
      } else {
        logger.warn(
          { exitCode: code, stderr: stderr.slice(-400) },
          "browser image pull failed; falling back to local cache",
        );
      }
      resolve();
    });
    child.on("error", (err) => {
      logger.warn({ err: err.message }, "docker pull spawn failed");
      resolve();
    });
  });
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

if (env.USE_DOCKER) {
  await killOrphanRunners();
  await pullRunnerImage();
}

const imageWatchdog = env.USE_DOCKER
  ? setInterval(() => void ensureRunnerImage(), 10 * 60 * 1000)
  : undefined;

const lane = createLane({ handIn: runHandIn, run: runCode });

async function addTestRun(testRunId: string) {
  if (await isCodeHandIn(testRunId)) lane.addHandIn(testRunId);
  else enqueue(testRunId);
}
const sweep = () =>
  sweepQueued({
    isTracked: (id) => isTracked(id) || lane.isTracked(id),
    add: addTestRun,
  });

// Not awaited: tests in the browser do not have to wait for it.
const lookForLanguages = () =>
  findLanguages().catch((err: unknown) =>
    logger.error({ err }, "could not look for languages"),
  );
const languageWatchdog = env.USE_DOCKER
  ? setInterval(() => void lookForLanguages(), 10 * 60 * 1000)
  : undefined;
if (env.USE_DOCKER) void lookForLanguages();

try {
  await requeueOrFail({});
  await sweep();
} catch (err) {
  logger.error({ err }, "boot recovery failed");
}

const sweeper = setInterval(() => {
  sweep().catch((err: unknown) => logger.error({ err }, "sweep failed"));
}, 30 * 1000);

const app = express();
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
  if (typeof got !== "string" || !safeEqual(got, env.TEST_RUNNER_SECRET)) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  next();
}

const health = createHealth({
  checks: { database: () => pingDatabase(db) },
  isDraining,
  onFailure: (check, err) =>
    logger.error({ check, err }, "readiness check failed"),
});

app.get("/health/live", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/health/ready", async (_req, res) => {
  const { ok, status, checks } = await health.ready();
  res.status(ok ? 200 : 503).json({ status, checks });
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    mode: env.RUNNER_MODE,
    ...getQueueSnapshot(),
    ...lane.snapshot(),
  });
});

// Before the small limit for everything else: a run brings its tests along.
app.use(codeRoutes(lane, checkSecret));
app.use(express.json({ limit: "1mb" }));

app.post("/enqueue", checkSecret, async (req, res) => {
  const body = req.body as { testRunId?: unknown } | undefined;
  if (!body || typeof body.testRunId !== "string") {
    res.status(400).json({ error: "testRunId required" });
    return;
  }
  await addTestRun(body.testRunId);
  res.json({ ok: true });
});

app.post("/enqueue-batch", checkSecret, async (req, res) => {
  const body = req.body as { testRunIds?: unknown } | undefined;
  if (!body || !Array.isArray(body.testRunIds)) {
    res.status(400).json({ error: "testRunIds array required" });
    return;
  }
  let queued = 0;
  for (const id of body.testRunIds) {
    if (typeof id === "string") {
      await addTestRun(id);
      queued += 1;
    }
  }
  res.json({ ok: true, queued });
});

app.get("/internal/queue", checkSecret, (_req, res) => {
  res.json({ ...getQueueSnapshot(), ...lane.snapshot() });
});

// Internal dashboard — orchestrator must not be exposed to the public internet.
app.get(["/", "/dashboard", "/admin/queues"], (_req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(dashboardHtml());
});

app.get("/dashboard/data", async (_req, res) => {
  try {
    const state = await getDashboardState();
    res.json(state);
  } catch (err) {
    logger.error({ err }, "dashboard data failed");
    res.status(500).json({ error: "dashboard query failed" });
  }
});

const server = app.listen(env.TEST_RUNNER_PORT, () => {
  logger.info("runner-orchestrator listening");
});

const reaperInterval = setInterval(
  () => {
    const cutoff = new Date(Date.now() - 15 * 60 * 1000);
    requeueOrFail({ startedAt: { lt: cutoff } }).catch((err: unknown) =>
      logger.error({ err }, "reaper failed"),
    );
  },
  5 * 60 * 1000,
);

async function shutdown() {
  if (isDraining()) return;
  logger.info("shutting down…");
  clearInterval(reaperInterval);
  clearInterval(sweeper);
  clearInterval(imageWatchdog);
  clearInterval(languageWatchdog);
  // If the container is killed first, boot recovery requeues what was running.
  await Promise.all([drainQueue(), lane.stop()]);
  await coolDown();
  await new Promise((resolve) => server.close(resolve));
  await db.$disconnect().catch(() => undefined);
  await flushTelemetry();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
