import type {
  CodeRun,
  InstalledLanguage,
  RunState,
} from "@tutly/utils/code-run";
import { createLogger, requestIdHeaders } from "@tutly/logger";

const logger = createLogger("api:runner-client");

type EnqueueResult = { ok: boolean; status?: number; error?: string };

const RUNNER_URL = process.env.TEST_RUNNER_URL;
const RUNNER_SECRET = process.env.TEST_RUNNER_SECRET;

async function postRunner(path: string, body: unknown): Promise<EnqueueResult> {
  if (!RUNNER_URL || !RUNNER_SECRET) {
    logger.warn({ path }, "runner url/secret not configured; skipping enqueue");
    return { ok: false, error: "runner-not-configured" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);

  try {
    const res = await fetch(`${RUNNER_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Secret": RUNNER_SECRET,
        ...requestIdHeaders(),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn({ err, path }, "runner enqueue failed");
    return { ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

export function enqueueTestRun(testRunId: string) {
  return postRunner("/enqueue", { testRunId });
}

export function enqueueTestRunBatch(testRunIds: string[]) {
  return postRunner("/enqueue-batch", { testRunIds });
}

/** `null`: the runner is away or does not know what was asked for. */
async function askRunner<T>(
  path: string,
  { body, timeoutMs = 5_000 }: { body?: unknown; timeoutMs?: number } = {},
): Promise<T | null> {
  if (!RUNNER_URL || !RUNNER_SECRET) return null;
  try {
    const res = await fetch(`${RUNNER_URL}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Secret": RUNNER_SECRET,
        ...requestIdHeaders(),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) return (await res.json()) as T;
    if (res.status !== 404)
      logger.warn({ status: res.status }, "runner refused");
  } catch (err) {
    logger.warn({ err }, "runner did not answer");
  }
  return null;
}

/** A run that is not kept. Only its owner can ask for the result. */
export const startCodeRun = (run: CodeRun, owner: string) =>
  askRunner<{ id: string }>("/runs", { body: { ...run, owner } });

/** Answers as soon as the run is done, or after `waitSeconds`. */
export const readCodeRun = (id: string, owner: string, waitSeconds: number) =>
  askRunner<RunState>(
    `/runs/${encodeURIComponent(id)}?${new URLSearchParams({ owner, wait: String(waitSeconds) })}`,
    { timeoutMs: (waitSeconds + 10) * 1000 },
  );

export const readLanguages = () => askRunner<InstalledLanguage[]>("/languages");
