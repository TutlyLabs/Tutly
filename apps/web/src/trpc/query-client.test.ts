import { TRPCClientError } from "@trpc/client";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createQueryClient } from "./query-client";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

function trpcError(code: string, httpStatus: number, message = code) {
  return new TRPCClientError(message, {
    result: { error: { message, code: -1, data: { code, httpStatus } } },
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

  it("re-checks the session without a word when a new password is due", async () => {
    vi.stubGlobal("window", {});
    vi.mocked(toast.error).mockClear();
    const onUnauthorized = vi.fn();
    const error = trpcError("FORBIDDEN", 403, "PASSWORD_CHANGE_REQUIRED");
    await failQuery(onUnauthorized, error);
    vi.unstubAllGlobals();
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(toast.error).not.toHaveBeenCalled();
  });

  describe("when calls are rate limited", () => {
    beforeEach(() => {
      vi.stubGlobal("window", {});
      vi.mocked(toast.error).mockClear();
    });
    afterEach(() => vi.unstubAllGlobals());

    it("shows the wait once for a whole page of calls and does not retry", async () => {
      const message = "Too many requests. Please try again in 12 seconds.";
      const queryFn = vi.fn(() =>
        Promise.reject(trpcError("TOO_MANY_REQUESTS", 429, message)),
      );
      const client = createQueryClient();
      await client
        .fetchQuery({ queryKey: ["q"], queryFn })
        .catch(() => undefined);

      expect(queryFn).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledWith(message, {
        id: "rate-limited",
      });
    });
  });
});
