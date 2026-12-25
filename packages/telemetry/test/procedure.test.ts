import { metrics, trace } from "@opentelemetry/api";
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DURATION_BUCKETS_SECONDS, withProcedureTelemetry } from "../src/procedure";

const call = { path: "courses.list", type: "query" };
const ok = async () => ({ ok: true }) as const;
const fail = (code: string) => async () => ({ ok: false, error: { code } }) as const;

afterEach(() => {
  metrics.disable();
  trace.disable();
  vi.restoreAllMocks();
});

async function collect(run: () => Promise<unknown>) {
  const exporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
  const reader = new PeriodicExportingMetricReader({ exporter, exportIntervalMillis: 3_600_000 });
  metrics.setGlobalMeterProvider(new MeterProvider({ readers: [reader] }));
  await run();
  await reader.forceFlush();
  const all = exporter.getMetrics().flatMap((r) => r.scopeMetrics.flatMap((s) => s.metrics));
  await reader.shutdown();
  return (name: string) =>
    all.find((metric) => metric.descriptor.name === name)?.dataPoints ?? [];
}

describe("withProcedureTelemetry", () => {
  it("returns the result untouched when telemetry is off", async () => {
    const result = { ok: true, data: 1 } as const;
    await expect(withProcedureTelemetry(call, async () => result)).resolves.toBe(result);
  });

  it("records one duration per call, by procedure only", async () => {
    const points = await collect(async () => {
      await withProcedureTelemetry(call, ok);
      await withProcedureTelemetry(call, fail("NOT_FOUND"));
    });
    const [point, ...rest] = points("trpc.server.duration");
    expect(rest).toHaveLength(0);
    expect(point?.attributes).toEqual({ procedure: "courses.list", type: "query" });
    expect(point?.value).toMatchObject({
      count: 2,
      buckets: { boundaries: DURATION_BUCKETS_SECONDS },
    });
  });

  it("separates server faults from client faults", async () => {
    const points = await collect(async () => {
      await withProcedureTelemetry(call, ok);
      await withProcedureTelemetry(call, fail("NOT_FOUND"));
      await withProcedureTelemetry(call, fail("INTERNAL_SERVER_ERROR"));
    });
    expect(
      points("trpc.server.errors").map(({ attributes, value }) => [attributes.fault, value]),
    ).toEqual([
      ["client", 1],
      ["server", 1],
    ]);
  });

  it("counts a thrown error as a server fault and rethrows it", async () => {
    const points = await collect(async () => {
      await expect(
        withProcedureTelemetry(call, () => Promise.reject(new Error("boom"))),
      ).rejects.toThrow("boom");
    });
    expect(points("trpc.server.errors")[0]?.attributes.fault).toBe("server");
  });

  it("still serves the request when telemetry itself throws", async () => {
    vi.spyOn(trace, "getTracer").mockImplementation(() => {
      throw new Error("telemetry down");
    });
    vi.spyOn(metrics, "getMeterProvider").mockImplementation(() => {
      throw new Error("telemetry down");
    });
    await expect(withProcedureTelemetry(call, ok)).resolves.toEqual({ ok: true });
  });

  it("costs next to nothing when off", async () => {
    const calls = 20_000;
    const time = async (run: () => Promise<unknown>) => {
      const start = performance.now();
      for (let i = 0; i < calls; i++) await run();
      return performance.now() - start;
    };
    await time(() => withProcedureTelemetry(call, ok));
    const perCallMs = (await time(() => withProcedureTelemetry(call, ok))) / calls;
    expect(perCallMs).toBeLessThan(0.05);
  });
});
