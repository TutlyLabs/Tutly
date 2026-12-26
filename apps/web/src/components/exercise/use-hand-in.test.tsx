// @vitest-environment happy-dom
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useHandIn } from "./use-hand-in";

const answers: (Error | { state: string })[] = [];

vi.mock("@/trpc/react", () => ({
  api: {
    useUtils: () => ({
      exercises: {
        open: { invalidate: () => Promise.resolve() },
        around: { invalidate: () => Promise.resolve() },
      },
    }),
    exercises: {
      handIn: { useMutation: () => ({ isPending: false }) },
      attempt: {
        useQuery: ({ attemptId }: { attemptId: string }, options: object) =>
          useQuery({
            ...options,
            queryKey: [attemptId],
            queryFn: () => {
              const answer = answers.shift();
              if (!answer || answer instanceof Error)
                throw answer ?? new Error("Asked too often");
              return answer;
            },
          }),
      },
    },
  },
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("asks again after a look that failed, and stops with the answer", async () => {
  answers.push(new Error("away"), { state: "CHECKING" }, { state: "DONE" });
  let now!: ReturnType<typeof useHandIn>;
  function Page() {
    now = useHandIn("e1");
    return null;
  }
  const root = createRoot(document.createElement("div"));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Page />
      </QueryClientProvider>,
    ),
  );
  await act(async () => now.show("a1"));
  const wait = () => act(() => vi.advanceTimersByTimeAsync(1600));
  await wait();
  await wait();
  expect(now.isWaiting).toBe(false);
  expect(now.attempt?.state).toBe("DONE");
  answers.push({ state: "CHECKING" });
  await wait();
  await wait();
  expect(answers).toHaveLength(1);
  await act(async () => root.unmount());
});
