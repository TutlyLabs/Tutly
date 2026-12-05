import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";

import { env, runnerImage, runnerMode } from "./env.js";
import { logger } from "./logger.js";

// nlink 0 means the directory was deleted while still mounted.
export async function workDirHealthy(): Promise<boolean> {
  try {
    const s = await stat(env.WORK_DIR);
    return s.isDirectory() && s.nlink > 0;
  } catch {
    return false;
  }
}

export function exitForRestart(reason: string): never {
  logger.fatal({ reason }, "exiting so the container restarts");
  process.exit(1);
}

function runDocker(args: string[], timeoutMs: number): Promise<number | null> {
  return new Promise((resolve) => {
    const child = spawn("docker", args, { stdio: "ignore" });
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve(code);
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve(null);
    });
  });
}

let pulling: Promise<void> | null = null;

// Image cleanups (ours or Coolify's) can remove the idle runner image; pull before the job timer starts.
export async function ensureRunnerImage(): Promise<void> {
  const image = runnerImage();
  if ((await runDocker(["image", "inspect", image], 15_000)) === 0) {
    return;
  }
  pulling ??= (async () => {
    logger.warn(`${runnerMode} image missing; pulling`);
    const code = await runDocker(["pull", image], 15 * 60_000);
    logger.info({ code }, `${runnerMode} image pull finished`);
  })().finally(() => {
    pulling = null;
  });
  await pulling;
}

export async function killOrphanRunners(): Promise<void> {
  const ids = await new Promise<string[]>((resolve) => {
    const child = spawn(
      "docker",
      [
        "ps",
        "-q",
        "--filter",
        "name=^tutly-browser-",
        "--filter",
        "name=^tutly-jest-",
      ],
      { stdio: ["ignore", "pipe", "ignore"] },
    );
    let out = "";
    child.stdout?.on("data", (c: Buffer) => (out += c.toString()));
    child.on("exit", () => resolve(out.split(/\s+/).filter(Boolean)));
    child.on("error", () => resolve([]));
  });
  if (ids.length === 0) return;
  logger.warn({ count: ids.length }, "killing orphaned runner containers");
  await new Promise<void>((resolve) => {
    const child = spawn("docker", ["kill", ...ids], { stdio: "ignore" });
    child.on("exit", () => resolve());
    child.on("error", () => resolve());
  });
}
