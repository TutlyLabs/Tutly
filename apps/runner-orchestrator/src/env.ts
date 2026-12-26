import { z } from "zod";

const schema = z.object({
  TEST_RUNNER_PORT: z
    .string()
    .default("3010")
    .transform((s) => Number(s)),
  TEST_RUNNER_SECRET: z
    .string()
    .min(16, "TEST_RUNNER_SECRET must be at least 16 chars"),

  WEB_BASE_URL: z.string().url(),

  RUNNER_MODE: z
    .literal("browser", {
      error: "RUNNER_MODE can only be browser. Remove it from the settings",
    })
    .default("browser"),

  CONCURRENCY: z
    .string()
    .default("2")
    .transform((s) => Number(s)),
  JOB_TIMEOUT_MS: z
    .string()
    .default("120000")
    .transform((s) => Number(s)),
  JOB_MEMORY_MB: z
    .string()
    .default("640")
    .transform((s) => Number(s)),
  JOB_CPU_LIMIT: z
    .string()
    .default("0.75")
    .transform((s) => Number(s)),
  // Below Docker's default 1024 so user-facing services win under contention.
  JOB_CPU_SHARES: z
    .string()
    .default("256")
    .transform((s) => Number(s)),
  // For coding exercises, which run next to the browser tests.
  CODE_CPU_LIMIT: z
    .string()
    .default("1")
    .transform((s) => Number(s)),
  // Budget for claim + workspace setup + callback, on top of JOB_TIMEOUT_MS.
  JOB_SETUP_BUDGET_MS: z
    .string()
    .default("60000")
    .transform((s) => Number(s)),
  JOB_PIDS_LIMIT: z
    .string()
    .default("128")
    .transform((s) => Number(s)),

  USE_DOCKER: z
    .string()
    .default("true")
    .transform((s) => s === "true" || s === "1"),
  BROWSER_IMAGE: z
    .string()
    .default("ghcr.io/tutlylabs/tutly-browser-runner:latest"),

  /** Behind it comes the name of an image: c, python, java, node or go. */
  CODE_IMAGE_PREFIX: z.string().default("ghcr.io/tutlylabs/tutly-code-"),

  DATABASE_URL: z.string(),

  LOG_LEVEL: z
    .enum(["trace", "debug", "info", "warn", "error"])
    .default("info"),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  process.stderr.write(
    `The runner cannot start.\n${z.prettifyError(parsed.error)}\n`,
  );
  process.exit(1);
}

export const env = parsed.data;
