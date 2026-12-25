import type { Histogram, MeterProvider, Span } from "@opentelemetry/api";
import {
  context,
  metrics,
  propagation,
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";

const SCOPE = "@tutly/jobs";

/** Jobs run from a second to over an hour. */
export const JOB_BUCKETS_SECONDS = [1, 5, 15, 30, 60, 180, 600, 1_800, 3_600];

export type TraceCarrier = Record<string, string>;

export interface JobInfo {
  queue: string;
  /** From {@link captureTrace}, stored with the job when it was enqueued. */
  trace?: TraceCarrier;
  enqueuedAt?: number;
}

export interface JobHandle {
  /** For jobs that report failure without throwing. Use a fixed set of reasons. */
  fail: (reason: string) => void;
}

function quietly<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

/** The current trace, in a form that can be stored with a job. */
export function captureTrace(): TraceCarrier {
  const carrier: TraceCarrier = {};
  quietly(() => propagation.inject(context.active(), carrier));
  return carrier;
}

/** Runs `fn` as part of the trace named in a request's headers, if any. */
export function withCallerTrace<T>(headers: unknown, fn: () => T): T {
  const caller = quietly(() => propagation.extract(context.active(), headers));
  return caller ? context.with(caller, fn) : fn();
}

let instruments: { provider: MeterProvider; duration: Histogram; wait: Histogram } | undefined;

function getInstruments() {
  const provider = metrics.getMeterProvider();
  if (instruments?.provider !== provider) {
    const meter = provider.getMeter(SCOPE);
    const options = { unit: "s", advice: { explicitBucketBoundaries: JOB_BUCKETS_SECONDS } };
    instruments = {
      provider,
      duration: meter.createHistogram("worker.job.duration", {
        ...options,
        description: "Time to run a background job, by outcome",
      }),
      wait: meter.createHistogram("worker.job.wait", {
        ...options,
        description: "Time a background job spent queued",
      }),
    };
  }
  return instruments;
}

/** Times and traces one job. A telemetry fault never reaches the job. */
export async function withJobTelemetry<T>(
  { queue, trace: carrier, enqueuedAt }: JobInfo,
  run: (job: JobHandle) => Promise<T>,
): Promise<T> {
  const startedAt = performance.now();
  let outcome = "ok";

  const parent = quietly(() => propagation.extract(ROOT_CONTEXT, carrier ?? {})) ?? ROOT_CONTEXT;
  const span: Span | undefined = quietly(() =>
    trace.getTracer(SCOPE).startSpan(
      `job ${queue}`,
      { kind: SpanKind.CONSUMER, attributes: { "messaging.destination.name": queue } },
      parent,
    ),
  );
  const handle: JobHandle = {
    fail: (reason) => {
      outcome = reason;
    },
  };

  try {
    return await (span
      ? context.with(trace.setSpan(parent, span), () => run(handle))
      : run(handle));
  } catch (error) {
    outcome = "error";
    throw error;
  } finally {
    quietly(() => {
      const { duration, wait } = getInstruments();
      duration.record((performance.now() - startedAt) / 1000, { queue, outcome });
      if (enqueuedAt !== undefined) {
        const waited = (Date.now() - enqueuedAt - (performance.now() - startedAt)) / 1000;
        wait.record(Math.max(0, waited), { queue });
      }
      span?.setAttribute("job.outcome", outcome);
      if (outcome !== "ok") span?.setStatus({ code: SpanStatusCode.ERROR });
    });
    quietly(() => span?.end());
  }
}

/** Reports how many jobs are in each state whenever metrics are exported. */
export function observeQueue(
  queue: string,
  read: () => Record<string, number> | Promise<Record<string, number>>,
): void {
  quietly(() =>
    metrics
      .getMeterProvider()
      .getMeter(SCOPE)
      .createObservableGauge("worker.queue.jobs", { description: "Jobs by state" })
      .addCallback(async (result) => {
        const states = await Promise.resolve(read()).catch(() => ({}));
        for (const [state, count] of Object.entries(states)) {
          result.observe(count, { queue, state });
        }
      }),
  );
}
