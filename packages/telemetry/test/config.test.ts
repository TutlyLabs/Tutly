import { describe, expect, it } from "vitest";

import { resolveConfig } from "../src/config";

const endpoint = "http://localhost:4318";

describe("resolveConfig", () => {
  it("is off unless an endpoint is set", () => {
    expect(resolveConfig({})).toBeNull();
    expect(resolveConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: "" })).toBeNull();
    expect(resolveConfig({ OTEL_SERVICE_NAME: "web" })).toBeNull();
  });

  it("can be switched off without removing the endpoint", () => {
    expect(
      resolveConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: endpoint, OTEL_SDK_DISABLED: "true" }),
    ).toBeNull();
  });

  it("turns on both signals for the shared endpoint, sampling 5% of traces", () => {
    expect(resolveConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: endpoint })).toEqual({
      traces: true,
      metrics: true,
      sampleRatio: 0.05,
      metricIntervalMs: 60_000,
    });
  });

  it("turns on one signal for a signal-specific endpoint or exporter", () => {
    expect(resolveConfig({ OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: endpoint })).toMatchObject({
      traces: false,
      metrics: true,
    });
    expect(
      resolveConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: endpoint, OTEL_TRACES_EXPORTER: "none" }),
    ).toMatchObject({ traces: false, metrics: true });
  });

  it.each([
    ["1", 1],
    ["0", 0],
    ["7", 1],
    ["-1", 0],
    ["lots", 0.05],
    ["", 0.05],
  ])("reads a sample ratio of %j as %d", (value, expected) => {
    expect(
      resolveConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: endpoint, OTEL_TRACES_SAMPLER_ARG: value })
        ?.sampleRatio,
    ).toBe(expected);
  });
});
