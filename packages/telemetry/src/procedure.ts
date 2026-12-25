import type { Counter, Histogram, MeterProvider, Span } from "@opentelemetry/api";
import { context, metrics, SpanStatusCode, trace } from "@opentelemetry/api";

const SCOPE = "@tutly/api";

/** Few and fixed, because every boundary is a stored series per procedure. */
export const DURATION_BUCKETS_SECONDS = [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

const SERVER_FAULTS: ReadonlySet<string> = new Set([
  "INTERNAL_SERVER_ERROR",
  "NOT_IMPLEMENTED",
  "BAD_GATEWAY",
  "SERVICE_UNAVAILABLE",
  "GATEWAY_TIMEOUT",
]);

interface ProcedureCall {
  path: string;
  type: string;
}

type ProcedureResult = { ok: true } | { ok: false; error: { code: string } };

interface Instruments {
  provider: MeterProvider;
  duration: Histogram;
  errors: Counter;
}

let instruments: Instruments | undefined;

// Rebuilt if the provider changes, because early callers get the no-op one.
function getInstruments(): Instruments {
  const provider = metrics.getMeterProvider();
  if (instruments?.provider !== provider) {
    const meter = provider.getMeter(SCOPE);
    instruments = {
      provider,
      duration: meter.createHistogram("trpc.server.duration", {
        unit: "s",
        description: "Time to run a tRPC procedure",
        advice: { explicitBucketBoundaries: DURATION_BUCKETS_SECONDS },
      }),
      errors: meter.createCounter("trpc.server.errors", {
        description: "Failed tRPC procedures by code",
      }),
    };
  }
  return instruments;
}

function quietly<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

function finish(
  call: ProcedureCall,
  span: Span | undefined,
  startedAt: number,
  code: string | undefined,
): void {
  quietly(() => {
    const { duration, errors } = getInstruments();
    const attributes = { procedure: call.path, type: call.type };
    duration.record((performance.now() - startedAt) / 1000, attributes);
    if (code) {
      const fault = SERVER_FAULTS.has(code) ? "server" : "client";
      errors.add(1, { ...attributes, code, fault });
      span?.setAttribute("trpc.code", code);
      if (fault === "server") span?.setStatus({ code: SpanStatusCode.ERROR });
    }
  });
  quietly(() => span?.end());
}

/** Times and traces one procedure. A telemetry fault never reaches the caller. */
export async function withProcedureTelemetry<T extends ProcedureResult>(
  call: ProcedureCall,
  next: () => Promise<T>,
): Promise<T> {
  const startedAt = performance.now();
  const span = quietly(() =>
    trace.getTracer(SCOPE).startSpan(`trpc ${call.path}`, {
      attributes: { "rpc.system": "trpc", "rpc.method": call.path, "trpc.type": call.type },
    }),
  );

  let code: string | undefined = "INTERNAL_SERVER_ERROR";
  try {
    const result = await (span
      ? context.with(trace.setSpan(context.active(), span), next)
      : next());
    code = result.ok ? undefined : result.error.code;
    return result;
  } finally {
    finish(call, span, startedAt, code);
  }
}
