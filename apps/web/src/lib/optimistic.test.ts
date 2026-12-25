import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { optimisticUpdate } from "./optimistic";

interface Page {
  users: { id: string; disabled: boolean }[];
}

const page = (disabled: boolean): Page => ({ users: [{ id: "a", disabled }] });

function setup(onError?: (error: Error) => void) {
  const client = new QueryClient();
  client.setQueryData(["users", { page: 1 }], page(false));
  client.setQueryData(["users", { page: 2 }], page(false));
  client.setQueryData(["courses"], page(false));
  const handlers = optimisticUpdate<Page, { id: string }>({
    client,
    queryKey: ["users"],
    apply: (data, { id }) => ({
      users: data.users.map((user) =>
        user.id === id ? { ...user, disabled: true } : user,
      ),
    }),
    onError,
  });
  return { client, handlers };
}

describe("optimisticUpdate", () => {
  it("changes every cached page of the query and nothing else", async () => {
    const { client, handlers } = setup();
    await handlers.onMutate({ id: "a" });
    expect(client.getQueryData(["users", { page: 1 }])).toEqual(page(true));
    expect(client.getQueryData(["users", { page: 2 }])).toEqual(page(true));
    expect(client.getQueryData(["courses"])).toEqual(page(false));
  });

  it("puts every page back when the server refuses", async () => {
    const onError = vi.fn();
    const { client, handlers } = setup(onError);
    const context = await handlers.onMutate({ id: "a" });
    handlers.onError(new Error("no"), { id: "a" }, context);
    expect(client.getQueryData(["users", { page: 1 }])).toEqual(page(false));
    expect(client.getQueryData(["users", { page: 2 }])).toEqual(page(false));
    expect(onError).toHaveBeenCalledOnce();
  });

  it("marks the pages stale once settled", async () => {
    const { client, handlers } = setup();
    await handlers.onMutate({ id: "a" });
    await handlers.onSettled();
    expect(client.getQueryState(["users", { page: 1 }])?.isInvalidated).toBe(
      true,
    );
  });
});
