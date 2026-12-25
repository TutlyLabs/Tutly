import { context, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace, TraceFlags } from "@opentelemetry/api";
import {
  InMemorySpanExporter,
  SamplingDecision,
  SimpleSpanProcessor,
  TracerProvider,
} from "@opentelemetry/sdk-trace";
import { describe, expect, it } from "vitest";

import { createSampler } from "../src/sampler";
import { sanitizeSpanName, sanitizingExporter } from "../src/sanitize";

describe("span sanitizing", () => {
  it("exports names, timing and status, and no user data", () => {
    const memory = new InMemorySpanExporter();
    const provider = new TracerProvider({
      spanProcessors: [new SimpleSpanProcessor({ exporter: sanitizingExporter(memory) })],
    });
    const span = provider.getTracer("test").startSpan("GET https://u:p@host.test/a/someone@example.com?q=1", {
      attributes: {
        "http.target": "/api/trpc/x?input=essay",
        "http.route": "/api/trpc/[trpc]",
        "db.query.text": "select secret",
        "next.span_name": "fetch https://host.test/?token=abc",
        "user.id": "u-1",
      },
    });
    span.recordException(new TypeError("student essay text"));
    span.setStatus({ code: SpanStatusCode.ERROR, message: "student essay text" });
    span.end();

    const [exported] = memory.getFinishedSpans();
    expect(exported).toBeDefined();
    expect(exported!.name).toBe("GET https://host.test");
    expect(exported!.attributes).toEqual({ "http.route": "/api/trpc/[trpc]" });
    expect(exported!.status).toEqual({ code: SpanStatusCode.ERROR });
    expect(exported!.events[0]?.attributes).toEqual({ "exception.type": "TypeError" });
    expect(exported!.spanContext().traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(exported!.duration).toHaveLength(2);
  });

  it.each([
    ["GET /api/trpc/[trpc]", "GET /api/trpc/[trpc]"],
    ["GET /search?q=name", "GET /search"],
    ["fetch GET https://api.test/users/42", "fetch GET https://api.test"],
    ["prisma:client:operation", "prisma:client:operation"],
  ])("turns %j into %j", (name, expected) => {
    expect(sanitizeSpanName(name)).toBe(expected);
  });
});

describe("sampler", () => {
  const decide = (ratio: number, traceId: string, target?: string, parent = ROOT_CONTEXT) =>
    createSampler(ratio).shouldSample(
      parent,
      traceId,
      "GET",
      SpanKind.SERVER,
      target ? { "http.target": target } : {},
      [],
    ).decision;

  const id = "f".repeat(32);

  it("follows the ratio", () => {
    expect(decide(1, id)).toBe(SamplingDecision.RECORD_AND_SAMPLED);
    expect(decide(0, id)).toBe(SamplingDecision.NOT_RECORD);
  });

  it("does not let a caller force tracing", () => {
    const parent = trace.setSpanContext(context.active(), {
      traceId: id,
      spanId: "1".repeat(16),
      traceFlags: TraceFlags.SAMPLED,
      isRemote: true,
    });
    expect(decide(0, id, "/", parent)).toBe(SamplingDecision.NOT_RECORD);
  });

  it("follows the caller inside our own services", () => {
    const parent = trace.setSpanContext(context.active(), {
      traceId: id,
      spanId: "1".repeat(16),
      traceFlags: TraceFlags.SAMPLED,
      isRemote: true,
    });
    const sampler = createSampler(0, { followCaller: true });
    expect(sampler.shouldSample(parent, id, "POST", SpanKind.SERVER, {}, []).decision).toBe(
      SamplingDecision.RECORD_AND_SAMPLED,
    );
  });

  it("skips health probes", () => {
    expect(decide(1, id, "/api/health/ready")).toBe(SamplingDecision.NOT_RECORD);
    expect(decide(1, id, "/health/live")).toBe(SamplingDecision.NOT_RECORD);
    expect(decide(1, id, "/healthy-habits")).toBe(SamplingDecision.RECORD_AND_SAMPLED);
  });
});
