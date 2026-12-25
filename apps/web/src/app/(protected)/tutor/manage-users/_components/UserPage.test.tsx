import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const app = vi.hoisted(() => ({
  invalidate: vi.fn(),
  mutations: {} as Record<string, { onSuccess?: () => unknown }>,
  actions: [] as { label: string; onClick: (user: object) => unknown }[],
}));

vi.mock("@/trpc/react", () => ({
  api: {
    useUtils: () => ({
      users: { getTutorManageUsersData: { invalidate: app.invalidate } },
    }),
    users: new Proxy(
      {},
      {
        get: (_, name) => ({
          useMutation: (options = {}) => {
            app.mutations[String(name)] = options;
            return { mutateAsync: () => Promise.resolve({ message: "Done" }) };
          },
        }),
      },
    ),
  },
}));
vi.mock("@/server/auth/client", () => ({ authClient: {} }));
vi.mock("@/components/table/DisplayTable", () => ({
  default: ({ actions }: { actions: typeof app.actions }) => {
    app.actions = actions;
    return null;
  },
}));

import UserPage from "./UserPage";

describe("the users table", () => {
  beforeEach(() => {
    app.invalidate.mockClear();
    renderToStaticMarkup(<UserPage data={[]} totalItems={0} />);
  });

  it.each(["createUser", "updateUser", "deleteUser", "bulkUpsert"])(
    "loads the list again after %s",
    async (mutation) => {
      await app.mutations[mutation]?.onSuccess?.();
      expect(app.invalidate).toHaveBeenCalledOnce();
    },
  );

  it("loads the list again after an account is disabled or enabled", async () => {
    const action = app.actions.find(({ label }) => label.startsWith("Disable"));
    await action?.onClick({ id: "user-1" });
    expect(app.invalidate).toHaveBeenCalledOnce();
  });
});
