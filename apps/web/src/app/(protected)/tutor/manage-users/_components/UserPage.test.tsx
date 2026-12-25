import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const app = vi.hoisted(() => ({
  invalidate: vi.fn(),
  mutations: {} as Record<string, { onSuccess?: () => unknown }>,
  actions: [] as { label: string; onClick: (user: object) => unknown }[],
  importUsers: undefined as ((rows: object[]) => Promise<unknown>) | undefined,
}));

vi.mock("@/trpc/react", () => ({
  api: {
    useUtils: () => ({
      users: { getTutorManageUsersData: { invalidate: app.invalidate } },
      client: {
        userImports: {
          status: {
            query: () =>
              Promise.resolve({
                state: "completed",
                result: { imported: 1, failed: [] },
              }),
          },
        },
      },
    }),
    userImports: {
      start: {
        useMutation: () => ({
          mutateAsync: () => Promise.resolve({ id: "import-1" }),
        }),
      },
    },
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
  default: (props: {
    actions: typeof app.actions;
    onBulkImport: typeof app.importUsers;
  }) => {
    app.actions = props.actions;
    app.importUsers = props.onBulkImport;
    return null;
  },
}));

import UserPage from "./UserPage";

describe("the users table", () => {
  beforeEach(() => {
    app.invalidate.mockClear();
    renderToStaticMarkup(<UserPage data={[]} totalItems={0} />);
  });

  it.each(["createUser", "updateUser", "deleteUser"])(
    "loads the list again after %s",
    async (mutation) => {
      await app.mutations[mutation]?.onSuccess?.();
      expect(app.invalidate).toHaveBeenCalledOnce();
    },
  );

  it("loads the list again after an import", async () => {
    await app.importUsers?.([{ name: "Ann" }]);
    expect(app.invalidate).toHaveBeenCalledOnce();
  });

  it("loads the list again after an account is disabled or enabled", async () => {
    const action = app.actions.find(({ label }) => label.startsWith("Disable"));
    await action?.onClick({ id: "user-1" });
    expect(app.invalidate).toHaveBeenCalledOnce();
  });
});
