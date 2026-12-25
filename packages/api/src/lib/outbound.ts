import { createLogger } from "@tutly/logger";

const logger = createLogger("api:outbound");

export class ServiceUnavailableError extends Error {
  constructor(
    readonly service: string,
    /** The network error; missing when the call was not sent. */
    readonly reason?: unknown,
  ) {
    super(`${service} is not responding. Please try again later.`);
    this.name = "ServiceUnavailableError";
  }
}

export interface OutboundOptions {
  /** Shown to users when the service is down. */
  service: string;
  timeoutMs: number;
  /** Stop the clock at the response headers, for bodies that are streamed on. */
  untilHeaders?: boolean;
  /** Consecutive failures before calls are refused without being sent. */
  failureLimit?: number;
  /** How long calls are refused before one is let through to check again. */
  cooldownMs?: number;
  /** Which answers mean the service itself is in trouble. */
  isFailure?: (status: number) => boolean;
}

export type OutboundFetch = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

/**
 * `fetch` with a deadline and a circuit breaker. Give each service its own
 * instance; naming it `fetch` covers every call in a module.
 */
export function createOutboundFetch({
  service,
  timeoutMs,
  untilHeaders = false,
  failureLimit = 5,
  cooldownMs = 30_000,
  isFailure = (status) => status >= 500,
}: OutboundOptions): OutboundFetch {
  let failures = 0;
  let blockedUntil = 0;

  const recordFailure = (reason: Record<string, unknown>) => {
    failures += 1;
    if (failures < failureLimit) return;
    blockedUntil = Date.now() + cooldownMs;
    if (failures === failureLimit) {
      logger.warn({ service, cooldownMs, ...reason }, "service paused");
    }
  };

  const recordSuccess = () => {
    if (failures >= failureLimit) logger.info({ service }, "service resumed");
    failures = 0;
    blockedUntil = 0;
  };

  return async (input, init) => {
    if (Date.now() < blockedUntil) throw new ServiceUnavailableError(service);
    // Only one caller checks a paused service; the rest keep failing fast.
    if (failures >= failureLimit) blockedUntil = Date.now() + timeoutMs;

    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), timeoutMs);
    timer.unref();

    let response: Response;
    try {
      response = await fetch(input, {
        ...init,
        signal: init?.signal
          ? AbortSignal.any([init.signal, deadline.signal])
          : deadline.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (init?.signal?.aborted) throw err;
      recordFailure({ err });
      throw new ServiceUnavailableError(service, err);
    }
    if (untilHeaders) clearTimeout(timer);

    if (isFailure(response.status)) {
      recordFailure({ status: response.status });
    } else {
      recordSuccess();
    }
    return response;
  };
}
