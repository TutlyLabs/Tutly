import { TRPCClientError } from "@trpc/client";
import { describe, expect, it, vi } from "vitest";

import { createQueryClient } from "./query-client";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

function trpcError(code: string, httpStatus: number) {
  return new TRPCClientError(code, {
    result: { error: { message: code, code: -1, data: { code, httpStatus } } },
  });
}

async function failQuery(onUnauthorized: () => void, error: Error) {
  const client = createQueryClient({ onUnauthorized });
  await client
    .fetchQuery({ queryKey: ["q"], queryFn: () => Promise.reject(error) })
    .catch(() => undefined);
}

async function failMutation(onUnauthorized: () => void, error: Error) {
  const client = createQueryClient({ onUnauthorized });
  await client
    .getMutationCache()
    .build(client, { mutationFn: () => Promise.reject(error) })
    .execute(undefined)
    .catch(() => undefined);
}

describe("createQueryClient", () => {
  it("re-checks the session when a query is rejected as UNAUTHORIZED", async () => {
    const onUnauthorized = vi.fn();
    await failQuery(onUnauthorized, trpcError("UNAUTHORIZED", 401));
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("re-checks the session when a mutation is rejected as UNAUTHORIZED", async () => {
    const onUnauthorized = vi.fn();
    await failMutation(onUnauthorized, trpcError("UNAUTHORIZED", 401));
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("leaves the session alone for other errors", async () => {
    const onUnauthorized = vi.fn();
    await failQuery(onUnauthorized, trpcError("FORBIDDEN", 403));
    await failMutation(onUnauthorized, new Error("network"));
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
