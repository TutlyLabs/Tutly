export interface TelemetryConfig {
  traces: boolean;
  metrics: boolean;
  /** Share of requests traced, 0 to 1. Metrics always cover every request. */
  sampleRatio: number;
  metricIntervalMs: number;
}

type Env = Record<string, string | undefined>;

const DEFAULT_SAMPLE_RATIO = 0.05;
const DEFAULT_METRIC_INTERVAL_MS = 60_000;

function numberOr(value: string | undefined, fallback: number, min: number, max: number) {
  const parsed = value?.trim() ? Number(value) : NaN;
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

/** Null unless an OTLP endpoint is configured, using the standard OTEL_* names. */
export function resolveConfig(env: Env = process.env): TelemetryConfig | null {
  if (env.OTEL_SDK_DISABLED?.toLowerCase() === "true") return null;

  const shared = Boolean(env.OTEL_EXPORTER_OTLP_ENDPOINT);
  const traces = shared || Boolean(env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT);
  const metrics = shared || Boolean(env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT);
  if (!traces && !metrics) return null;

  return {
    traces: traces && env.OTEL_TRACES_EXPORTER !== "none",
    metrics: metrics && env.OTEL_METRICS_EXPORTER !== "none",
    sampleRatio: numberOr(env.OTEL_TRACES_SAMPLER_ARG, DEFAULT_SAMPLE_RATIO, 0, 1),
    metricIntervalMs: numberOr(
      env.OTEL_METRIC_EXPORT_INTERVAL,
      DEFAULT_METRIC_INTERVAL_MS,
      1_000,
      3_600_000,
    ),
  };
}
