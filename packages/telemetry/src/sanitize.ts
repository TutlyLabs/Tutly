import type { Attributes } from "@opentelemetry/api";
import type { ReadableSpan, SpanExporter } from "@opentelemetry/sdk-trace";

/** Everything else is dropped: URLs, query text, headers, messages, ids. */
const ALLOWED_ATTRIBUTES: ReadonlySet<string> = new Set([
  "db.operation.name",
  "db.system",
  "db.system.name",
  "error.type",
  "http.method",
  "http.request.method",
  "http.response.status_code",
  "http.route",
  "http.status_code",
  "job.outcome",
  "messaging.destination.name",
  "method",
  "model",
  "next.route",
  "next.rsc",
  "next.span_type",
  "rpc.method",
  "rpc.system",
  "server.address",
  "server.port",
  "trpc.code",
  "trpc.type",
]);

const pick = (attributes: Attributes | undefined, allowed: ReadonlySet<string>): Attributes =>
  Object.fromEntries(Object.entries(attributes ?? {}).filter(([key]) => allowed.has(key)));

const EVENT_ATTRIBUTES: ReadonlySet<string> = new Set(["exception.type"]);

/** Keeps the host of a URL and drops its path and query. */
export function sanitizeSpanName(name: string): string {
  return name
    .replace(/([a-z][a-z0-9+.-]*:\/\/)(?:[^\s/@]*@)?([^\s/?#]+)\S*/gi, "$1$2")
    .replace(/[?#]\S*/g, "")
    .slice(0, 200);
}

export function sanitizeSpan(span: ReadableSpan): ReadableSpan {
  const overrides: Partial<ReadableSpan> = {
    name: sanitizeSpanName(span.name),
    attributes: pick(span.attributes, ALLOWED_ATTRIBUTES),
    status: { code: span.status.code },
    events: span.events.map((event) => ({
      ...event,
      attributes: pick(event.attributes, EVENT_ATTRIBUTES),
    })),
    links: span.links.map(({ context }) => ({ context })),
  };
  return Object.create(
    span,
    Object.fromEntries(
      Object.entries(overrides).map(([key, value]) => [key, { value, enumerable: true }]),
    ),
  ) as ReadableSpan;
}

export function sanitizingExporter(inner: SpanExporter): SpanExporter {
  return {
    export: (spans, done) => inner.export(spans.map(sanitizeSpan), done),
    shutdown: () => inner.shutdown(),
    forceFlush: () => inner.forceFlush?.() ?? Promise.resolve(),
  };
}
