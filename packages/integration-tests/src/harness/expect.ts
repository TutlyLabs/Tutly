import { TRPCError } from "@trpc/server";
import { expect } from "vitest";

const DENIED = ["UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND"];

/** Which denial code is used may change; being denied may not. */
export async function expectDenied(call: Promise<unknown>) {
  const error = await call.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error, "the call should have been denied").toBeInstanceOf(TRPCError);
  expect(DENIED).toContain((error as TRPCError).code);
}

/** Accepts success or a deliberate error, but not an unexpected failure. */
export async function expectHandled(call: Promise<unknown>) {
  const code = await call.then(
    () => "OK",
    (reason: unknown) => (reason as Partial<TRPCError>).code,
  );
  expect(code).not.toBe("INTERNAL_SERVER_ERROR");
}

export async function expectError(call: Promise<unknown>, code: string) {
  await expect(call).rejects.toMatchObject({ code });
}
