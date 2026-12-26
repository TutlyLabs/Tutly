import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const save = vi.hoisted(() => ({ options: {} as { onError?: unknown } }));

vi.mock("@/components/auth/ProtectedShell", () => ({
  useAuthSession: () => ({ user: { id: "u1" } }),
}));
vi.mock("@/trpc/react", () => ({
  saveWhileLeaving: vi.fn(),
  api: {
    useUtils: () => ({}),
    videos: {
      getProgress: { useQuery: () => ({ isFetching: true }) },
      saveProgress: {
        useMutation: (options: object) => {
          save.options = options;
          return { mutateAsync: vi.fn() };
        },
      },
    },
  },
}));

import { useWatchProgress } from "./use-watch-progress";

const Player = () => {
  useWatchProgress("v1", "https://x.test/a.mp4");
  return null;
};

it("answers for its own failures, so that no message is shown for them", () => {
  renderToStaticMarkup(<Player />);
  // Without one every failed change is reported, see `query-client.ts`.
  expect(save.options.onError).toBeTypeOf("function");
});
