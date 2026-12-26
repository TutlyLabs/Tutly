import type { CodeResult, CodeRun } from "@tutly/utils/code-run";
import { requestIdHeaders } from "@tutly/logger";

import { env } from "./env.js";
import { logger } from "./logger.js";

interface TestReport {
  testRunId: string;
  status: "PASSED" | "FAILED" | "ERROR";
  results?: Array<{
    testCaseId?: string;
    title: string;
    file: string;
    visibility: "VISIBLE" | "HIDDEN";
    passed: boolean;
    points?: number;
    durationMs?: number;
    output?: string;
    error?: string;
    metadata?: unknown;
  }>;
  jestReport?: unknown;
  errorMessage?: string;
  logsArtifactId?: string;
  reportArtifactId?: string;
}

type CallbackBody = TestReport | { testRunId: string; codeResult: CodeResult };

const RETRY_DELAYS_MS = [1_000, 3_000, 9_000];

// Retries network errors, 429 and 5xx; 4xx responses are final.
async function postWithRetry(path: string, body: unknown): Promise<Response> {
  const url = `${env.WEB_BASE_URL}${path}`;
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt - 1]));
    }
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Service-Token": env.TEST_RUNNER_SECRET,
          ...requestIdHeaders(),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok || (res.status < 500 && res.status !== 429)) return res;
      lastError = new Error(`status ${res.status}`);
    } catch (err) {
      lastError = err;
    }
    logger.warn(
      { path, attempt: attempt + 1, err: lastError },
      "web call failed",
    );
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export async function postResults(body: CallbackBody): Promise<boolean> {
  try {
    const res = await postWithRetry("/api/test-runner/callback", body);
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      logger.warn(
        {
          status: res.status,
          detail: text.slice(0, 300),
          testRunId: body.testRunId,
        },
        "callback non-2xx",
      );
    }
    return res.ok;
  } catch (err) {
    logger.error({ err, testRunId: body.testRunId }, "callback failed");
    return false;
  }
}

interface SentProject {
  template?: string;
  options?: Record<string, unknown>;
  files?: Record<string, string | { code?: string }>;
}

export interface ClaimedRun {
  id: string;
  submissionId: string;
  assignmentId: string;
  projects?: { visible: SentProject; hidden: SentProject | null };
  /** Of a coding exercise. Then nothing else is there. */
  codeRun?: CodeRun;
  submission: {
    id: string;
    data: Record<string, string | { code?: string }>;
    attachmentId: string;
  };
  assignment: { id: string; sandboxTemplate: string | null };
}

export interface RunFetchResult {
  claimed: boolean;
  run?: ClaimedRun;
}

/** `peek` only reads an earlier run and changes nothing. */
export async function claimRun(
  testRunId: string,
  { peek = false } = {},
): Promise<RunFetchResult> {
  const res = await postWithRetry("/api/test-runner/claim", {
    testRunId,
    peek,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`claim failed: ${res.status} ${text}`);
  }
  return (await res.json()) as RunFetchResult;
}
