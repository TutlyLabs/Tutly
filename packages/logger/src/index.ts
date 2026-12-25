import { hostname } from "node:os";

import { pino } from "pino";
import type { DestinationStream, Level, Logger, LoggerOptions } from "pino";

import { getRequestContext } from "./context";
import { sanitize, scrubText, serializeError } from "./redact";

export { getRequestContext, runWithRequestContext } from "./context";
export type { RequestContext } from "./context";
export { REDACT_CENSOR, isSensitiveKey, sanitize, scrubText, serializeError } from "./redact";
export { REQUEST_ID_HEADER, isValidRequestId, resolveRequestId } from "./request-id";
export type { Level, Logger } from "pino";

export type Bindings = Record<string, unknown>;

const LEVELS: readonly string[] = ["fatal", "error", "warn", "info", "debug", "trace", "silent"];

/**
 * Tests must not emit; everything else follows LOG_LEVEL and falls back to info.
 */
export function resolveLevel(env: NodeJS.ProcessEnv = process.env): Level | "silent" {
  const configured = env.LOG_LEVEL?.trim().toLowerCase();
  if (configured && LEVELS.includes(configured)) {
    return configured as Level | "silent";
  }
  if (env.NODE_ENV === "test") return "silent";
  return "info";
}

// pino falls back to the raw error message when no message is given.
const logMethod: NonNullable<LoggerOptions["hooks"]>["logMethod"] = function (args, method) {
  const [first, second] = args as [unknown, unknown];
  const err = first instanceof Error ? first : (first as { err?: unknown } | null)?.err;
  if (second === undefined && err instanceof Error) {
    const bindings = first instanceof Error ? { err } : (first as Bindings);
    method.apply(this, [bindings, String(serializeError(err).message)] as never);
    return;
  }
  method.apply(this, args);
};

export function buildLoggerOptions(overrides: LoggerOptions = {}): LoggerOptions {
  return {
    level: resolveLevel(),
    timestamp: pino.stdTimeFunctions.isoTime,
    base: { instance: hostname() },
    mixin: () => ({ ...getRequestContext() }),
    formatters: {
      level: (label) => ({ level: label }),
      log: sanitize,
    },
    // The default would re-serialize what sanitize already reduced.
    serializers: { err: (value: unknown) => value },
    hooks: { logMethod, streamWrite: scrubText },
    ...overrides,
  };
}

/**
 * Exposed so tests can supply their own destination stream.
 */
export function createRootLogger(
  overrides: LoggerOptions = {},
  destination?: DestinationStream,
): Logger {
  const options = buildLoggerOptions(overrides);
  const root: Logger = destination ? pino(options, destination) : pino(options);

  // pino skips formatters.bindings for children; they inherit this override.
  const child = root.child;
  root.child = function (this: Logger, bindings: Bindings, childOptions?: object) {
    return child.call(this, sanitize(bindings), childOptions as never);
  } as typeof root.child;
  return root;
}

export const logger: Logger = createRootLogger();

export function createLogger(name: string, bindings: Bindings = {}): Logger {
  return logger.child({ name, ...bindings });
}

/** Forwards the current request id on calls to our own services. */
export function requestIdHeaders(): Record<string, string> {
  const { requestId } = getRequestContext();
  return requestId ? { "x-request-id": requestId } : {};
}

/**
 * @deprecated Use {@link logger} or {@link createLogger} with structured fields.
 */
export function log(message: string, bindings: Bindings = {}): void {
  logger.info(bindings, message);
}
