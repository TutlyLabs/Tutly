import { context, metrics, propagation, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { captureTrace, observeQueue, withCallerTrace, withJobTelemetry } from "../src/job";

let spans: InMemorySpanExporter;
let metricExporter: InMemoryMetricExporter;
let reader: PeriodicExportingMetricReader;

beforeEach(() => {
  spans = new InMemorySpanExporter();
  metricExporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
  reader = new PeriodicExportingMetricReader({
    exporter: metricExporter,
    exportIntervalMillis: 3_600_000,
  });
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  trace.setGlobalTracerProvider(
    new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter: spans })] }),
  );
  metrics.setGlobalMeterProvider(new MeterProvider({ readers: [reader] }));
});

afterEach(() => {
  vi.restoreAllMocks();
  context.disable();
  propagation.disable();
  trace.disable();
  metrics.disable();
});

async function points(name: string) {
  await reader.forceFlush();
  return metricExporter
    .getMetrics()
    .flatMap((r) => r.scopeMetrics.flatMap((s) => s.metrics))
    .filter((metric) => metric.descriptor.name === name)
    .flatMap((metric) => metric.dataPoints as { attributes: object; value: unknown }[]);
}

describe("withJobTelemetry", () => {
  it("continues the trace of the request that enqueued the job", async () => {
    const tracer = trace.getTracer("test");
    let carrier = {};
    let requestTrace = "";
    tracer.startActiveSpan("request", (span) => {
      requestTrace = span.spanContext().traceId;
      carrier = captureTrace();
      span.end();
    });

    await withJobTelemetry({ queue: "q", trace: carrier }, async () => {
      tracer.startSpan("inside").end();
    });

    const byName = Object.fromEntries(spans.getFinishedSpans().map((s) => [s.name, s]));
    expect(byName["job q"]!.spanContext().traceId).toBe(requestTrace);
    expect(byName.inside!.parentSpanContext?.spanId).toBe(byName["job q"]!.spanContext().spanId);
  });

  it("carries a caller's trace from request headers into the job", async () => {
    const traceId = "0af7651916cd43dd8448eb211c80319c";
    const headers = { traceparent: `00-${traceId}-b7ad6b7169203331-01` };
    const carrier = withCallerTrace(headers, captureTrace);
    await withJobTelemetry({ queue: "q", trace: carrier }, async () => undefined);
    expect(spans.getFinishedSpans()[0]!.spanContext().traceId).toBe(traceId);
    expect(withCallerTrace({}, captureTrace)).toEqual({});
  });

  it("starts a new trace when the job carries none, or a broken one", async () => {
    for (const carrier of [undefined, {}, { traceparent: "nonsense" }]) {
      await expect(withJobTelemetry({ queue: "q", trace: carrier }, async () => 1)).resolves.toBe(1);
    }
    expect(spans.getFinishedSpans()).toHaveLength(3);
  });

  it("records duration by outcome, and time spent waiting", async () => {
    await withJobTelemetry({ queue: "q", enqueuedAt: Date.now() - 4_000 }, async () => undefined);
    await withJobTelemetry({ queue: "q" }, async ({ fail }) => fail("timeout"));
    await expect(
      withJobTelemetry({ queue: "q" }, () => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");

    const outcomes = (await points("worker.job.duration")).map((p) => p.attributes);
    expect(outcomes).toEqual([
      { queue: "q", outcome: "ok" },
      { queue: "q", outcome: "timeout" },
      { queue: "q", outcome: "error" },
    ]);
    const [wait] = await points("worker.job.wait");
    expect((wait!.value as { sum: number }).sum).toBeCloseTo(4, 0);
  });

  it("runs the job even if telemetry throws", async () => {
    vi.spyOn(trace, "getTracer").mockImplementation(() => {
      throw new Error("down");
    });
    vi.spyOn(metrics, "getMeterProvider").mockImplementation(() => {
      throw new Error("down");
    });
    vi.spyOn(propagation, "extract").mockImplementation(() => {
      throw new Error("down");
    });
    await expect(withJobTelemetry({ queue: "q" }, async () => "done")).resolves.toBe("done");
    expect(() => observeQueue("q", () => ({ waiting: 1 }))).not.toThrow();
  });
});

describe("observeQueue", () => {
  it("reports each state, and nothing when the queue cannot be read", async () => {
    observeQueue("good", async () => ({ waiting: 3, active: 1 }));
    observeQueue("bad", () => Promise.reject(new Error("redis down")));
    const seen = (await points("worker.queue.jobs")).map((p) => [p.attributes, p.value]);
    expect(seen).toEqual([
      [{ queue: "good", state: "waiting" }, 3],
      [{ queue: "good", state: "active" }, 1],
    ]);
  });
});
