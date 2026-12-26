import { inject } from "vitest";

import { createWorkerDatabase } from "./database";
import { startObjectStore } from "./object-store";
import {
  GIT_HOST,
  localFetch,
  SERVICE_SECRET,
  TEST_RUNNER,
  VIDEO_WORKER,
} from "./services";

const UNUSED_SERVICES = [
  "REDIS_URL",
  "FIREBASE_SERVICE_ACCOUNT_JSON",
  "APNS_KEY",
  "CLOUDFLARE_API_TOKEN",
  "COOLIFY_TOKEN",
];

const shared = globalThis as { integrationDatabaseReady?: Promise<void> };

async function prepareWorker() {
  for (const name of UNUSED_SERVICES) delete process.env[name];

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

  const { endpoint, bucket } = await startObjectStore();
  Object.assign(process.env, {
    AWS_ENDPOINT: endpoint,
    AWS_BUCKET_NAME: bucket,
    AWS_ACCESS_KEY: "integration-tests",
    AWS_SECRET_KEY: "integration-tests",
    AWS_S3_PUBLIC_URL: "https://media.example.test",
    RESEND_API_KEY: "integration-tests",
    TEST_RUNNER_URL: TEST_RUNNER,
    TEST_RUNNER_SECRET: SERVICE_SECRET,
    VIDEO_WORKER_URL: VIDEO_WORKER,
    VIDEO_WORKER_SECRET: SERVICE_SECRET,
    WORKER_SECRET: SERVICE_SECRET,
    WORK_DIR: `${inject("storageDir")}/video-worker`,
    GITHUB_CLIENT_ID: "integration-tests",
    GITHUB_CLIENT_SECRET: "integration-tests",
    GITEA_API_URL: GIT_HOST,
    GITEA_ADMIN_TOKEN: "integration-tests-git-token",
  });
}

shared.integrationDatabaseReady ??= prepareWorker();
await shared.integrationDatabaseReady;
globalThis.fetch = localFetch;
