import {
  REQUEST_ID_HEADER,
  resolveRequestId,
  runWithRequestContext,
} from "@tutly/logger";

/** Tags everything a route handler logs with the id set in `proxy.ts`. */
export function withRequestContext<A extends [Request, ...unknown[]], R>(
  handler: (...args: A) => R,
): (...args: A) => R {
  return (...args) =>
    runWithRequestContext(
      { requestId: resolveRequestId(args[0].headers.get(REQUEST_ID_HEADER)) },
      () => handler(...args),
    );
}
