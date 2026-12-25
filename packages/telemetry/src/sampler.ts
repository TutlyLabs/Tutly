import type { Sampler } from "@opentelemetry/sdk-trace";
import {
  ParentBasedSampler,
  SamplingDecision,
  TraceIdRatioBasedSampler,
} from "@opentelemetry/sdk-trace";

const HEALTH_PATH = /^\/(?:api\/)?health(?:\/|$)/;

/**
 * A public service applies the ratio to remote parents too, so a caller cannot
 * force tracing by sending a sampled `traceparent`. An internal one follows its
 * caller, so traces are complete. Health probes are never traced.
 */
export function createSampler(ratio: number, { followCaller = false } = {}): Sampler {
  const byRatio = new TraceIdRatioBasedSampler(ratio);
  const sampler = new ParentBasedSampler(
    followCaller
      ? { root: byRatio }
      : { root: byRatio, remoteParentSampled: byRatio, remoteParentNotSampled: byRatio },
  );
  return {
    shouldSample(context, traceId, name, kind, attributes, links) {
      const target = attributes["http.target"] ?? attributes["url.path"];
      if (typeof target === "string" && HEALTH_PATH.test(target)) {
        return { decision: SamplingDecision.NOT_RECORD };
      }
      return sampler.shouldSample(context, traceId, name, kind, attributes, links);
    },
    toString: () => `Tutly(${sampler.toString()})`,
  };
}
