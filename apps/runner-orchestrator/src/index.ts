import { flushTelemetry } from "./telemetry.js";

import { spawn } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import express from "express";

import {
  REQUEST_ID_HEADER,
  resolveRequestId,
  runWithRequestContext,
} from "@tutly/logger";

import { dashboardHtml, getDashboardState } from "./dashboard.js";
import { db } from "./db.js";
import { env, runnerImage, runnerMode } from "./env.js";
import { logger } from "./logger.js";
import { drainQueue, enqueue, getQueueSnapshot, isDraining } from "./queue.js";
import { requeueOrFail, sweepQueued } from "./recovery.js";
import {
  ensureRunnerImage,
  exitForRestart,
  killOrphanRunners,
  workDirHealthy,
} from "./workdir.js";
import { createHealth, pingDatabase } from "@tutly/db/health";
import { withCallerTrace } from "@tutly/telemetry/job";

function pullRunnerImage(): Promise<void> {
  return new Promise((resolve) => {
    logger.info(`pulling ${runnerMode} image`);
    const child = spawn("docker", ["pull", runnerImage()], {
      stdio: "pipe",
    });
    let stderr = "";
    child.stderr?.on("data", (c: Buffer) => {
      stderr += c.toString();
    });
    child.on("exit", (code) => {
      if (code === 0) {
        logger.info(`${runnerMode} image pull complete`);
      } else {
        logger.warn(
          { exitCode: code, stderr: stderr.slice(-400) },
          `${runnerMode} image pull failed; falling back to local cache`,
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

await rm(env.WORK_DIR, { recursive: true, force: true }).catch(() => undefined);
await mkdir(env.WORK_DIR, { recursive: true }).catch(() => undefined);
if (!(await workDirHealthy())) {
  exitForRestart("work dir unusable at boot");
}
logger.info("work dir reset");

if (env.USE_DOCKER) {
  await killOrphanRunners();
  await pullRunnerImage();
}

const workDirWatchdog = setInterval(() => {
  void workDirHealthy().then((ok) => {
    if (!ok) exitForRestart("work dir disappeared");
  });
}, 60 * 1000);

const imageWatchdog = env.USE_DOCKER
  ? setInterval(() => void ensureRunnerImage(), 10 * 60 * 1000)
  : undefined;

try {
  await requeueOrFail({});
  await sweepQueued();
} catch (err) {
  logger.error({ err }, "boot recovery failed");
}

const sweeper = setInterval(() => {
  sweepQueued().catch((err: unknown) => logger.error({ err }, "sweep failed"));
}, 30 * 1000);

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
  if (typeof got !== "string" || !safeEqual(got, env.TEST_RUNNER_SECRET)) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  next();
}

const health = createHealth({
  checks: {
    database: () => pingDatabase(db),
    workDir: async () => {
      if (!(await workDirHealthy())) throw new Error("work dir unusable");
    },
  },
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

app.get("/health", async (_req, res) => {
  const ok = await workDirHealthy();
  res
    .status(ok ? 200 : 503)
    .json({ ok, mode: runnerMode, ...getQueueSnapshot() });
});

app.post("/enqueue", checkSecret, (req, res) => {
  const body = req.body as { testRunId?: unknown } | undefined;
  if (!body || typeof body.testRunId !== "string") {
    res.status(400).json({ error: "testRunId required" });
    return;
  }
  enqueue(body.testRunId);
  res.json({ ok: true });
});

app.post("/enqueue-batch", checkSecret, (req, res) => {
  const body = req.body as { testRunIds?: unknown } | undefined;
  if (!body || !Array.isArray(body.testRunIds)) {
    res.status(400).json({ error: "testRunIds array required" });
    return;
  }
  let queued = 0;
  for (const id of body.testRunIds) {
    if (typeof id === "string") {
      enqueue(id);
      queued += 1;
    }
  }
  res.json({ ok: true, queued });
});

app.get("/internal/queue", checkSecret, (_req, res) => {
  res.json(getQueueSnapshot());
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
  clearInterval(workDirWatchdog);
  clearInterval(imageWatchdog);
  // If the container is killed first, boot recovery requeues what was running.
  await drainQueue();
  await new Promise((resolve) => server.close(resolve));
  await db.$disconnect().catch(() => undefined);
  await flushTelemetry();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
