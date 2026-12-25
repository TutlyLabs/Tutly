import type { Sampler } from "@opentelemetry/sdk-trace";
import {
  ParentBasedSampler,
  SamplingDecision,
  TraceIdRatioBasedSampler,
} from "@opentelemetry/sdk-trace";

const HEALTH_PATH = /^\/(?:api\/)?health(?:\/|$)/;

/**
 * Applies the ratio to remote parents too, so a caller cannot force tracing by
 * sending a sampled `traceparent`. Health probes are never traced.
 */
export function createSampler(ratio: number): Sampler {
  const byRatio = new TraceIdRatioBasedSampler(ratio);
  const sampler = new ParentBasedSampler({
    root: byRatio,
    remoteParentSampled: byRatio,
    remoteParentNotSampled: byRatio,
  });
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
