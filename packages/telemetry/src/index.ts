import { createRequire, syncBuiltinESMExports } from "node:module";
import { hostname } from "node:os";
import { monitorEventLoopDelay } from "node:perf_hooks";

import type { DiagLogger, Meter } from "@opentelemetry/api";
import { context, diag, DiagLogLevel, metrics, propagation, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-proto";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { registerInstrumentations } from "@opentelemetry/instrumentation";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import {
  defaultResource,
  detectResources,
  envDetector,
  resourceFromAttributes,
} from "@opentelemetry/resources";
import { MeterProvider, PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { BatchSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace";
import { PrismaInstrumentation } from "@prisma/instrumentation";

import { resolveConfig } from "./config";
import { createSampler } from "./sampler";
import { sanitizingExporter } from "./sanitize";

export { resolveConfig } from "./config";
export type { TelemetryConfig } from "./config";

export interface TelemetryOptions {
  serviceName: string;
  serviceVersion?: string;
  /** Reached only by our own services, so it follows their sampling decision. */
  internal?: boolean;
  /** Called for export problems, at most once a minute. */
  onWarning?: (message: string) => void;
}

export interface Telemetry {
  shutdown: () => Promise<void>;
}

const WARNING_INTERVAL_MS = 60_000;

function throttled(report: (message: string) => void): DiagLogger {
  let last = -Infinity;
  const warn = (message: string) => {
    const now = Date.now();
    if (now - last < WARNING_INTERVAL_MS) return;
    last = now;
    report(message.slice(0, 300));
  };
  const ignore = () => undefined;
  return { error: warn, warn, info: ignore, debug: ignore, verbose: ignore };
}

function observeProcess(meter: Meter): () => void {
  const delay = monitorEventLoopDelay({ resolution: 20 });
  delay.enable();
  meter
    .createObservableGauge("nodejs.eventloop.delay.p99", {
      unit: "s",
      description: "99th percentile event loop delay since the last export",
    })
    .addCallback((result) => {
      if (delay.count > 0) result.observe(delay.percentile(99) / 1e9);
      delay.reset();
    });
  meter
    .createObservableGauge("process.memory.usage", {
      unit: "By",
      description: "Resident memory",
    })
    .addCallback((result) => result.observe(process.memoryUsage.rss()));
  return () => delay.disable();
}

/** Returns null, having loaded nothing global, when no endpoint is configured. */
export function startTelemetry(options: TelemetryOptions): Telemetry | null {
  const config = resolveConfig();
  if (!config) return null;

  if (options.onWarning) {
    diag.setLogger(throttled(options.onWarning), {
      logLevel: DiagLogLevel.WARN,
      suppressOverrideMessage: true,
    });
  }

  const resource = defaultResource()
    .merge(
      resourceFromAttributes({
        "service.name": options.serviceName,
        "service.version": options.serviceVersion ?? "dev",
        "service.instance.id": hostname(),
      }),
    )
    .merge(detectResources({ detectors: [envDetector] }));

  const stops: (() => unknown)[] = [];

  if (config.metrics) {
    const meterProvider = new MeterProvider({
      resource,
      readers: [
        new PeriodicExportingMetricReader({
          exporter: new OTLPMetricExporter(),
          exportIntervalMillis: config.metricIntervalMs,
          exportTimeoutMillis: Math.min(10_000, config.metricIntervalMs),
        }),
      ],
    });
    metrics.setGlobalMeterProvider(meterProvider);
    stops.push(observeProcess(meterProvider.getMeter("@tutly/telemetry")));
    stops.push(() => meterProvider.shutdown());
  }

  if (config.traces) {
    const tracerProvider = new TracerProvider({
      resource,
      sampler: createSampler(config.sampleRatio, { followCaller: options.internal }),
      spanLimits: { attributeCountLimit: 32, eventCountLimit: 8 },
      spanProcessors: [
        new BatchSpanProcessor({
          exporter: sanitizingExporter(new OTLPTraceExporter()),
          maxQueueSize: 2_048,
          exportTimeoutMillis: 10_000,
        }),
      ],
    });
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    propagation.setGlobalPropagator(new W3CTraceContextPropagator());
    trace.setGlobalTracerProvider(tracerProvider);
    stops.push(
      registerInstrumentations({
        tracerProvider,
        instrumentations: [
          new UndiciInstrumentation({ requireParentforSpans: true }),
          new HttpInstrumentation({
            disableIncomingRequestInstrumentation: true,
            requireParentforOutgoingSpans: true,
          }),
          new PrismaInstrumentation({
            ignoreSpanTypes: ["prisma:client:serialize", "prisma:client:compile"],
          }),
        ],
      }),
    );
    stops.push(() => tracerProvider.shutdown());

    // Patches happen on require, so do that now rather than hope nothing has
    // loaded these yet, and pass them on to ES module imports.
    const load = createRequire(`${process.cwd()}/`);
    load("http");
    load("https");
    syncBuiltinESMExports();
  }

  return {
    shutdown: async () => {
      await Promise.allSettled(stops.map(async (stop) => stop()));
    },
  };
}
