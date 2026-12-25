import { Prisma } from "@tutly/db/client";

export type CheckStatus = "ok" | "failed";

export interface HealthReport {
  ok: boolean;
  status: "ok" | "draining" | "unavailable";
  checks: Record<string, CheckStatus>;
}

export interface HealthOptions {
  checks: Record<string, () => Promise<unknown>>;
  isDraining?: () => boolean;
  onFailure?: (check: string, error: unknown) => void;
  timeoutMs?: number;
  cacheMs?: number;
  /** A check that stays broken is reported again after this long. */
  repeatFailureMs?: number;
}

export interface Health {
  /** Can this process serve a request right now? */
  ready: () => Promise<HealthReport>;
  /** Follows `ready` until it first passes, then only reports draining. */
  startup: () => Promise<HealthReport>;
}

function withTimeout(task: Promise<unknown>, timeoutMs: number) {
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
  });
  return Promise.race([task, deadline]).finally(() => clearTimeout(timer));
}

export function createHealth({
  checks,
  isDraining = () => false,
  onFailure,
  timeoutMs = 2_000,
  cacheMs = 1_000,
  repeatFailureMs = 30_000,
}: HealthOptions): Health {
  let started = false;
  const reportedAt = new Map<string, number>();
  let latest: { at: number; report: Promise<HealthReport> } | undefined;

  const runChecks = async (): Promise<HealthReport> => {
    const entries = await Promise.all(
      Object.entries(checks).map(async ([name, check]) => {
        try {
          await withTimeout(check(), timeoutMs);
          reportedAt.delete(name);
          return [name, "ok"] as const;
        } catch (error) {
          const last = reportedAt.get(name);
          if (last === undefined || Date.now() - last >= repeatFailureMs) {
            reportedAt.set(name, Date.now());
            onFailure?.(name, error);
          }
          return [name, "failed"] as const;
        }
      }),
    );
    const ok = entries.every(([, status]) => status === "ok");
    started ||= ok;
    return {
      ok,
      status: ok ? "ok" : "unavailable",
      checks: Object.fromEntries(entries),
    };
  };

  const draining = (): HealthReport => ({
    ok: false,
    status: "draining",
    checks: {},
  });

  // Shared and briefly cached, so a public probe cannot become database load.
  const ready = async () => {
    if (isDraining()) return draining();
    if (!latest || Date.now() - latest.at >= cacheMs) {
      latest = { at: Date.now(), report: runChecks() };
    }
    return latest.report;
  };

  const startup = async (): Promise<HealthReport> => {
    if (isDraining()) return draining();
    return started ? { ok: true, status: "ok", checks: {} } : ready();
  };

  return { ready, startup };
}

interface RawClient {
  $queryRawUnsafe: (query: string) => Promise<unknown>;
}

export function pingDatabase(db: RawClient): Promise<unknown> {
  return db.$queryRawUnsafe("SELECT 1");
}

const DRIFT_CODES: ReadonlySet<unknown> = new Set(["P2021", "P2022"]);

/** Models this build queries whose table or a column is missing. */
export async function findSchemaDrift(db: object): Promise<string[]> {
  const delegates = db as Record<
    string,
    { findMany: (args: object) => Promise<unknown> }
  >;
  const drifted: string[] = [];
  for (const model of Object.keys(Prisma.ModelName)) {
    const delegate = delegates[model.charAt(0).toLowerCase() + model.slice(1)];
    try {
      // Matches no row but still names every column.
      await delegate?.findMany({ where: { OR: [] } });
    } catch (error) {
      if (!DRIFT_CODES.has((error as { code?: unknown }).code)) throw error;
      drifted.push(model);
    }
  }
  return drifted;
}

/** Passes once and stays passed; a failure is retried, but not on every probe. */
export function schemaCheck(db: object, retryMs = 10_000) {
  let current: { at: number; result: Promise<void> } | undefined;
  let passed = false;

  const run = async () => {
    const drifted = await findSchemaDrift(db);
    if (drifted.length > 0) {
      throw new Error(`database schema is behind: ${drifted.join(", ")}`);
    }
    passed = true;
  };

  return (): Promise<void> => {
    if (passed) return Promise.resolve();
    if (!current || Date.now() - current.at >= retryMs) {
      current = { at: Date.now(), result: run() };
    }
    return current.result;
  };
}
