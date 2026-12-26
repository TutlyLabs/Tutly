import { dehydrate, onlineManager } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@tutly/ui/toast";

import { createQueryClient } from "./query-client";

vi.mock("@tutly/ui/toast", () => ({ toast: { report: vi.fn() } }));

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

  it("leaves it to a page that says itself what is wrong", async () => {
    vi.stubGlobal("window", {});
    vi.mocked(toast.report).mockClear();
    const ask = (meta?: Record<string, unknown>) =>
      createQueryClient()
        .fetchQuery({
          queryKey: ["q"],
          queryFn: () => Promise.reject(trpcError("NOT_FOUND", 404)),
          meta,
        })
        .catch(() => undefined);
    await ask({ isSaidByPage: true });
    expect(toast.report).not.toHaveBeenCalled();
    await ask();
    expect(toast.report).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it("re-checks the session without a word when a new password is due", async () => {
    vi.stubGlobal("window", {});
    vi.mocked(toast.report).mockClear();
    const onUnauthorized = vi.fn();
    const error = trpcError("FORBIDDEN", 403, "PASSWORD_CHANGE_REQUIRED");
    await failQuery(onUnauthorized, error);
    vi.unstubAllGlobals();
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(toast.report).not.toHaveBeenCalled();
  });

  describe("when calls are rate limited", () => {
    beforeEach(() => {
      vi.stubGlobal("window", {});
      vi.mocked(toast.report).mockClear();
    });
    afterEach(() => vi.unstubAllGlobals());

    it("shows the wait once for a whole page of calls and does not retry", async () => {
      const error = trpcError("TOO_MANY_REQUESTS", 429);
      const queryFn = vi.fn(() => Promise.reject(error));
      const client = createQueryClient();
      await client
        .fetchQuery({ queryKey: ["q"], queryFn })
        .catch(() => undefined);

      expect(queryFn).toHaveBeenCalledTimes(1);
      expect(toast.report).toHaveBeenCalledExactlyOnceWith(error);
    });
  });

  it("keeps a change that waits for the connection out of the saved cache", () => {
    onlineManager.setOnline(false);
    const client = createQueryClient();
    const cache = client.getMutationCache();
    void cache
      .build(client, { mutationFn: () => Promise.resolve() })
      .execute(undefined);
    const waiting = cache.getAll().filter(({ state }) => state.isPaused);
    const saved = dehydrate(client).mutations;
    onlineManager.setOnline(true);
    expect(waiting).toHaveLength(1);
    expect(saved).toEqual([]);
  });
});
