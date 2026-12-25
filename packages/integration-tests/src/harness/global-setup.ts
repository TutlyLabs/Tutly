import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TestProject } from "vitest/node";

import {
  assertLocalServer,
  createTemplate,
  DEFAULT_SERVER_URL,
  dropDatabases,
} from "./database";

declare module "vitest" {
  export interface ProvidedContext {
    serverUrl: string;
    runPid: number;
    storageDir: string;
  }
}

export default async function setup(project: TestProject) {
  // DATABASE_URL is never read: a developer's .env may point anywhere.
  const serverUrl = process.env.TEST_DATABASE_URL ?? DEFAULT_SERVER_URL;
  assertLocalServer(serverUrl);

  await dropDatabases(serverUrl, process.pid);
  await createTemplate(serverUrl, process.pid);
  const storageDir = await mkdtemp(path.join(tmpdir(), "tutly-tests-"));

  project.provide("serverUrl", serverUrl);
  project.provide("runPid", process.pid);
  project.provide("storageDir", storageDir);

  return async () => {
    await rm(storageDir, { recursive: true, force: true });
    await dropDatabases(serverUrl, process.pid);
  };
}
