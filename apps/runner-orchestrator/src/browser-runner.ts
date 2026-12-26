import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

import type { Projects } from "./projects.js";
import type { MappedReport, RunOutcome } from "./report.js";
import type { DriverOutcome } from "./result-mapper.js";
import { env } from "./env.js";
import { logger } from "./logger.js";
import { PACKAGES_FILE } from "./projects.js";
import { mapDriverOutcome, mergeReports } from "./result-mapper.js";

const NETWORK = "bridge";
/** More than any real report, less than what would hurt this process. */
const MAX_ANSWER = 16 * 1024 * 1024;

type Answer =
  | { visible: DriverOutcome }
  | { isReady: true }
  | { hidden: DriverOutcome };

const dockerArgs = (containerName: string) => [
  "run",
  "--rm",
  "--interactive",
  "--name",
  containerName,
  `--network=${NETWORK}`,
  "--read-only",
  "--tmpfs",
  "/tmp:rw,noexec,nosuid,size=128m",
  `--memory=${env.JOB_MEMORY_MB}m`,
  `--memory-swap=${env.JOB_MEMORY_MB}m`,
  `--cpus=${env.JOB_CPU_LIMIT}`,
  `--cpu-shares=${env.JOB_CPU_SHARES}`,
  `--pids-limit=${env.JOB_PIDS_LIMIT}`,
  "--security-opt=no-new-privileges",
  "--cap-drop=ALL",
  env.BROWSER_IMAGE,
];

const docker = (...args: string[]) =>
  new Promise<boolean>((resolve) => {
    const child = spawn("docker", args, { stdio: "ignore" });
    const timer = setTimeout(() => child.kill("SIGKILL"), 10_000);
    child.on("error", () => resolve(false));
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve(code === 0);
    });
  });

export const containerNameOf = (runId: string) =>
  `tutly-browser-${runId.replace(/[^a-zA-Z0-9_-]/g, "")}-${Date.now()}`;

function withoutPackages(outcome: DriverOutcome): DriverOutcome {
  const { [PACKAGES_FILE]: ours, ...testsByPath } = outcome.testsByPath ?? {};
  if (!ours) return outcome;
  const fileErrors = outcome.fileErrors?.filter(
    ({ path }) => path !== PACKAGES_FILE,
  );
  return {
    ...outcome,
    testsByPath,
    fileErrors,
    noTestsInManifest:
      Object.keys(testsByPath).length === 0 && !fileErrors?.length,
  };
}

const failed = (message: string): MappedReport => ({
  status: "ERROR",
  results: [],
  errorMessage: message,
  raw: { ok: false, error: message },
});

/**
 * Runs the visible tests, then the hidden ones in the same container. They only
 * go in once its network is cut, and nothing of it is left afterwards.
 */
export async function runBrowser(
  { visible, hidden }: Projects,
  containerName: string,
): Promise<RunOutcome> {
  if (!env.USE_DOCKER) {
    return {
      kind: "spawn-failed",
      error: "browser runner requires USE_DOCKER=true",
    };
  }
  logger.debug("spawning browser runner");
  const child = spawn("docker", dockerArgs(containerName), {
    stdio: ["pipe", "pipe", "pipe"],
  });

  let stderrTail = "";
  child.stderr.on("data", (chunk: Buffer) => {
    stderrTail = (stderrTail + chunk.toString("utf-8")).slice(-8000);
  });
  // Writing to a container that is gone; its exit says why.
  child.stdin.on("error", () => undefined);
  const send = (message: object) =>
    child.stdin.write(`${JSON.stringify(message)}\n`);

  const ended = new Promise<RunOutcome>((resolve) => {
    child.on("error", (err) =>
      resolve({ kind: "spawn-failed", error: err.message }),
    );
    child.on("exit", (code, signal) => {
      if (code === 137) return resolve({ kind: "oom", stderrTail });
      const reason =
        stderrTail.slice(-1000) ||
        `runner exited code=${code ?? "?"} signal=${signal ?? "-"} without results`;
      resolve({ kind: "completed", report: failed(reason), stderrTail });
    });
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<RunOutcome>((resolve) => {
    timer = setTimeout(() => {
      logger.warn("browser run timed out");
      resolve({ kind: "timeout", stderrTail });
    }, env.JOB_TIMEOUT_MS);
  });

  async function talk(): Promise<RunOutcome> {
    send({ visible, hasHidden: hidden !== null });
    let report: MappedReport | undefined;
    let received = 0;
    const done = (result: MappedReport): RunOutcome => ({
      kind: "completed",
      report: result,
      stderrTail,
    });

    for await (const line of createInterface({ input: child.stdout })) {
      received += line.length;
      if (received > MAX_ANSWER) return done(failed("the report is too large"));
      const answer = JSON.parse(line) as Answer;

      if ("visible" in answer) {
        const outcome = withoutPackages(answer.visible);
        report = mapDriverOutcome(outcome, "VISIBLE");
        const hasStarted =
          report.status !== "ERROR" &&
          Object.keys(outcome.testsByPath ?? {}).length +
            Number(outcome.noTestsInManifest ?? false) >
            0;
        if (!hidden || !hasStarted) return done(report);
      } else if ("isReady" in answer) {
        const isCut = await docker(
          "network",
          "disconnect",
          "--force",
          NETWORK,
          containerName,
        );
        if (!isCut) return done(failed("the network could not be cut"));
        send({ hidden });
      } else if (report && hidden) {
        return done(
          mergeReports(report, { outcome: answer.hidden, project: hidden }),
        );
      }
    }
    // The answers have ended early, so the container has too.
    return ended;
  }

  try {
    return await Promise.race([
      talk().catch(
        (err: unknown): RunOutcome => ({
          kind: "completed",
          report: failed(err instanceof Error ? err.message : String(err)),
          stderrTail,
        }),
      ),
      timeout,
      ended.then((outcome) =>
        outcome.kind === "completed"
          ? // Its last answer may still be on the way.
            new Promise<RunOutcome>((resolve) =>
              setTimeout(() => resolve(outcome), 1_000),
            )
          : outcome,
      ),
    ]);
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null) child.kill("SIGKILL");
    await docker("kill", containerName);
  }
}
