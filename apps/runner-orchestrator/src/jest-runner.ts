import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";

import type { JestJsonReport } from "./jest-result-mapper.js";
import type { MappedReport, RunOutcome } from "./report.js";
import { env } from "./env.js";
import { mapJestReport } from "./jest-result-mapper.js";
import { logger } from "./logger.js";

function jestArgs(reportPath: string): string[] {
  return [
    "--json",
    `--outputFile=${reportPath}`,
    "--testTimeout=15000",
    "--maxWorkers=1",
    "--workerIdleMemoryLimit=256MB",
    "--colors=false",
    "--ci",
  ];
}

function dockerArgs(hostCwd: string, containerName: string): string[] {
  return [
    "run",
    "--rm",
    "--name",
    containerName,
    "--network=none",
    "--read-only",
    "--tmpfs",
    "/tmp:rw,noexec,nosuid,size=64m",
    `--memory=${env.JOB_MEMORY_MB}m`,
    `--memory-swap=${env.JOB_MEMORY_MB}m`,
    `--cpus=${env.JOB_CPU_LIMIT}`,
    `--cpu-shares=${env.JOB_CPU_SHARES}`,
    `--pids-limit=${env.JOB_PIDS_LIMIT}`,
    "--security-opt=no-new-privileges",
    "--cap-drop=ALL",
    "-v",
    `${hostCwd}:/work:rw`,
    env.JEST_IMAGE,
    ...jestArgs("/work/report.json"),
  ];
}

function toHostPath(localPath: string): string {
  if (!env.WORK_DIR_HOST || env.WORK_DIR_HOST === env.WORK_DIR) {
    return localPath;
  }
  const rel = path.relative(env.WORK_DIR, localPath);
  return path.join(env.WORK_DIR_HOST, rel);
}

export async function runJest(cwd: string): Promise<RunOutcome> {
  const workRoot = path.resolve(env.WORK_DIR);
  const resolvedCwd = path.resolve(cwd);
  if (
    resolvedCwd !== workRoot &&
    !resolvedCwd.startsWith(workRoot + path.sep)
  ) {
    return { kind: "spawn-failed", error: "cwd outside WORK_DIR" };
  }
  const reportPathLocal = path.join(resolvedCwd, "report.json");
  const useDocker = env.USE_DOCKER;
  const hostCwd = toHostPath(resolvedCwd);
  const containerName = `tutly-jest-${path.basename(resolvedCwd).replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const cmd = useDocker ? "docker" : "node";
  const cmdArgs = useDocker
    ? dockerArgs(hostCwd, containerName)
    : [
        path.join(resolvedCwd, "node_modules", ".bin", "jest"),
        ...jestArgs(reportPathLocal),
      ];

  logger.debug("spawning jest runner");

  return await new Promise<RunOutcome>((resolve) => {
    const child = spawn(cmd, cmdArgs, {
      cwd: useDocker ? undefined : resolvedCwd,
      detached: !useDocker,
      env: useDocker
        ? process.env
        : {
            ...process.env,
            NODE_OPTIONS: "--max-old-space-size=384",
            CI: "1",
          },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stderrBuf = "";
    let resolved = false;

    const killRun = async () => {
      if (!useDocker) {
        if (child.pid) {
          try {
            process.kill(-child.pid, "SIGKILL");
          } catch {
            // Process group already gone.
          }
        }
        return;
      }
      await new Promise<void>((done) => {
        const killer = spawn("docker", ["kill", containerName], {
          stdio: "ignore",
        });
        killer.on("exit", () => done());
        killer.on("error", () => done());
        setTimeout(() => done(), 3000);
      });
    };

    const finalize = async (outcome: RunOutcome) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timeoutTimer);
      if (memoryTimer) clearInterval(memoryTimer);
      if (child.exitCode === null) child.kill("SIGKILL");
      await killRun();
      resolve(outcome);
    };

    child.stderr?.on("data", (chunk: Buffer) => {
      stderrBuf += chunk.toString("utf-8");
      if (stderrBuf.length > 8000) stderrBuf = stderrBuf.slice(-8000);
    });

    child.on("error", (err) => {
      finalize({ kind: "spawn-failed", error: err.message });
    });

    child.on("exit", async (code, signal) => {
      if (useDocker && code === 137) {
        finalize({ kind: "oom", stderrTail: stderrBuf });
        return;
      }
      if (signal === "SIGKILL" && !resolved) {
        finalize({ kind: "timeout", stderrTail: stderrBuf });
        return;
      }
      let report: MappedReport;
      try {
        const raw = await readFile(reportPathLocal, "utf-8");
        report = mapJestReport(
          JSON.parse(raw) as JestJsonReport,
          useDocker ? "/work" : resolvedCwd,
        );
      } catch (err) {
        logger.warn({ err, stderr: stderrBuf }, "could not read report.json");
        report = {
          status: "ERROR",
          results: [],
          errorMessage:
            stderrBuf.slice(-1000) ||
            `jest exited code=${code ?? "?"} signal=${signal ?? "-"} without report.json`,
          raw: { ok: false, error: "no report.json" },
        };
      }
      finalize({ kind: "completed", report, stderrTail: stderrBuf });
    });

    const timeoutTimer = setTimeout(() => {
      logger.warn("jest run timed out");
      finalize({ kind: "timeout", stderrTail: stderrBuf });
    }, env.JOB_TIMEOUT_MS);

    // The cgroup enforces the cap under Docker; poll RSS otherwise.
    const memoryTimer: ReturnType<typeof setInterval> | null = useDocker
      ? null
      : setInterval(() => {
          if (!child.pid) return;
          void readFile(`/proc/${child.pid}/status`, "utf-8")
            .then((status) => {
              const match = /VmRSS:\s+(\d+)\s+kB/.exec(status);
              if (match && Number(match[1]) > env.JOB_MEMORY_MB * 1024) {
                logger.warn(
                  { vmRssKb: Number(match[1]) },
                  "jest over memory cap",
                );
                finalize({ kind: "oom", stderrTail: stderrBuf });
              }
            })
            .catch(() => undefined);
        }, 2000);
  });
}
