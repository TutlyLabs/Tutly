import { inject } from "vitest";

import { createWorkerDatabase } from "./database";

const EXTERNAL_SERVICES = [
  "FIREBASE_SERVICE_ACCOUNT_JSON",
  "TEST_RUNNER_URL",
  "TEST_RUNNER_SECRET",
  "VIDEO_WORKER_URL",
  "CLOUDFLARE_API_TOKEN",
  "COOLIFY_TOKEN",
];

const shared = globalThis as { integrationDatabaseReady?: Promise<void> };

async function prepareWorker() {
  for (const name of EXTERNAL_SERVICES) delete process.env[name];

  process.env.DATABASE_URL = await createWorkerDatabase(
    inject("serverUrl"),
    inject("runPid"),
    process.env.VITEST_POOL_ID ?? "0",
  );
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  process.env.BETTER_AUTH_SECRET = "integration-tests-only-secret-value";
  process.env.STORAGE_S3_ENDPOINT = "http://localhost:9";
  process.env.STORAGE_S3_BUCKET = "integration-tests";
  process.env.STORAGE_S3_ACCESS_KEY = "integration-tests";
  process.env.STORAGE_S3_SECRET_KEY = "integration-tests";

  globalThis.fetch = (input) =>
    Promise.reject(
      new Error(
        `Integration tests must not use the network: ${input instanceof Request ? input.url : String(input)}`,
      ),
    );
}

shared.integrationDatabaseReady ??= prepareWorker();
await shared.integrationDatabaseReady;
