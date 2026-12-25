export const REQUEST_ID_HEADER = "x-request-id";

const VALID_REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;

export function isValidRequestId(value: unknown): value is string {
  return typeof value === "string" && VALID_REQUEST_ID.test(value);
}

/** Reuses a well-formed inbound id; anything else is replaced, never logged. */
export function resolveRequestId(value?: unknown): string {
  return isValidRequestId(value) ? value : globalThis.crypto.randomUUID();
}
