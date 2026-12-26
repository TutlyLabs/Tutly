// @vitest-environment happy-dom
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Streak } from "./words";
import { StreakButton } from "./StreakButton";
import { WeekDays } from "./WeekDays";

const server = vi.hoisted(() => ({
  features: ["engagement.streak"],
  run: 0,
  doneToday: false,
  pace: 3,
  nextPace: null as number | null,
  asked: 0,
  isClassNext: true,
  isOwnVideo: true,
  doClassesCount: true,
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@tutly/ui/toast", () => ({ toast: { done: toast } }));

const TODAY = "2026-12-16";
const streakNow = () =>
  ({
    run: server.run,
    runWeeks: 1,
    bestRun: 20,
    pace: server.pace,
    nextPace: server.nextPace,
    hasChosenPace: false,
    doClassesCount: server.doClassesCount,
    week: {
      weekKey: "2026-12-14",
      target: server.pace,
      activeDays: server.doneToday ? 1 : 0,
      hasClasses: true,
      days: [14, 15, 16, 17, 18, 19, 20].map((day) => ({
        day: `2026-12-${day}`,
        isActive: `2026-12-${day}` === TODAY && server.doneToday,
        protectedBy: null,
      })),
    },
  }) as unknown as Streak;

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@/trpc/react", () => {
  const streak = ["streak"];
  return {
    api: {
      useUtils: () => {
        const client = useQueryClient();
        const nothing = { invalidate: () => Promise.resolve() };
        return {
          home: { week: nothing },
          engagement: {
            streak: {
              invalidate: () => client.invalidateQueries({ queryKey: streak }),
            },
          },
        };
      },
      home: {
        student: {
          useQuery: () => ({
            data: {
              course: { id: "c1" },
              watch: server.isClassNext
                ? [
                    {
                      id: "k50",
                      number: 50,
                      title: "session-50",
                      heldAt: new Date("2026-12-15T12:00:00Z"),
                      isLive: false,
                      hasRecording: true,
                      countsForDay: server.isOwnVideo,
                    },
                  ]
                : [],
              todo: [{ id: "a8", title: "Fetch users", hasStarted: true }],
            },
          }),
        },
      },
      features: {
        mine: {
          useQuery: (_: undefined, options: object) =>
            useQuery({
              queryKey: ["features"],
              queryFn: () => [{ courseId: "c1", features: server.features }],
              ...options,
            }),
        },
      },
      engagement: {
        streak: {
          useQuery: (_: undefined, options: object) =>
            useQuery({
              queryKey: streak,
              queryFn: () => {
                server.asked += 1;
                return streakNow();
              },
              ...options,
            }),
        },
        setPace: {
          useMutation: (options: object) =>
            useMutation({
              mutationFn: ({ pace }: { pace: number }) => {
                server.nextPace = pace;
                return Promise.resolve();
              },
              ...options,
            }),
        },
      },
    },
  };
});

describe("the streak in the top bar", () => {
  let root: Root;
  let client: QueryClient;
  const text = () => document.body.textContent ?? "";
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const show = async (isStudent = true, page: ReactNode = null) => {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <StreakButton isStudent={isStudent} />
          {page}
        </QueryClientProvider>,
      ),
    );
    await wait(10);
  };
  const handIn = () => {
    const mutation = client.getMutationCache().build(client, {
      mutationKey: [["submissions", "createSubmission"]],
      mutationFn: () => Promise.resolve(),
    });
    return act(() => mutation.execute(undefined));
  };
  const open = () => act(async () => document.querySelector("button")!.click());

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.useFakeTimers({ now: new Date(`${TODAY}T06:30:00Z`) });
    Object.assign(server, {
      features: ["engagement.streak"],
      run: 4,
      doneToday: false,
      pace: 3,
      nextPace: null,
      asked: 0,
      isClassNext: true,
    });
    toast.mockClear();
    client = new QueryClient();
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    client.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is not there while it is off, and staff never ask for it", async () => {
    server.features = [];
    await show();
    expect(document.querySelector("button")).toBeNull();
    server.features = ["engagement.streak"];
    client.clear();
    await show(false);
    expect(document.querySelector("button")).toBeNull();
    expect(server.asked).toBe(0);
  });

  it("shows the number, and no zero before the first day", async () => {
    await show();
    const label = () =>
      document.querySelector("button")?.getAttribute("aria-label");
    expect(text()).toBe("4 days");
    expect(label()).toBe("4 active days");
    server.run = 0;
    await act(() => client.invalidateQueries());
    await wait(10);
    expect(text()).toBe("");
    expect(label()).toBe("Your week");
  });

  it("says once when today starts to count", async () => {
    await show();
    server.run = 5;
    server.doneToday = true;
    await handIn();
    expect(toast).not.toHaveBeenCalled();
    await wait(2_100);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls[0]?.[0]).toBe("Today counts. 5 days.");
    expect(text()).toBe("5 days");
    const asked = server.asked;
    await wait(30 * 60_000);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(server.asked).toBe(asked);
  });

  it("leaves it to the tick where the week is on the page", async () => {
    const days = streakNow().week.days;
    await show(true, <WeekDays days={days} />);
    server.run = 5;
    server.doneToday = true;
    await handIn();
    await wait(2_100);
    expect(text()).toContain("5 days");
    expect(toast).not.toHaveBeenCalled();
  });

  it("offers one easy thing, until today counts", async () => {
    await show();
    await open();
    expect(document.querySelector("a")?.getAttribute("href")).toContain("k50");
    server.isClassNext = false;
    await show();
    expect(text()).toContain("Fetch users");
    expect(text()).toContain("Continue");
    server.doneToday = true;
    await act(() => client.invalidateQueries());
    await wait(10);
    expect(document.querySelector("a")).toBeNull();
    expect(text()).toContain("You never need every day");
  });

  it("offers and promises no class when all are on YouTube", async () => {
    Object.assign(server, { isOwnVideo: false, doClassesCount: false });
    await show();
    await open();
    expect(document.querySelector("a")?.getAttribute("href")).toContain("a8");
    expect(text()).toContain("A day counts with something handed in, or ten");
    Object.assign(server, { isOwnVideo: true, doClassesCount: true });
    await act(() => client.invalidateQueries());
    await wait(10);
    expect(text()).toContain("A day counts with a class, something handed in");
  });

  it("says nothing when the day already counted on opening", async () => {
    server.doneToday = true;
    await show();
    await act(() => client.invalidateQueries());
    await wait(10);
    expect(toast).not.toHaveBeenCalled();
  });

  it("changes the weekly goal and says from when", async () => {
    await show();
    await open();
    expect(text()).toContain("0 of 3 days.");
    expect(text()).toContain("Your longest: 20");
    await act(async () => [...document.querySelectorAll("input")][2]!.click());
    await wait(10);
    expect(server.nextPace).toBe(5);
    expect(text()).toContain("5 from Monday");
  });
});
