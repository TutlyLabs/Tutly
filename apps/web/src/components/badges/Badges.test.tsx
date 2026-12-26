// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Badges } from "./Badges";

const server = vi.hoisted(() => ({ wall: null as unknown, seen: vi.fn() }));
const celebrate = vi.hoisted(() => vi.fn());
vi.mock("@tutly/ui/celebrate", () => ({ celebrate }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/trpc/react", () => ({
  api: {
    engagement: {
      badges: { useQuery: () => ({ data: server.wall }) },
      markBadgesSeen: { useMutation: () => ({ mutate: server.seen }) },
    },
  },
}));

const earned = (id: string, count = 1, isSeen = true) => ({
  id,
  count,
  at: new Date("2026-12-24T06:30:00Z"),
  course: null,
  isSeen,
});
const LEVEL = { level: 12, points: 738, startsAt: 660, nextAt: 780 };

describe("the page of badges", () => {
  let root: Root;
  const text = () => document.body.textContent ?? "";
  const show = (wall: object) => {
    server.wall = { level: LEVEL, open: [], surprisesLeft: 2, ...wall };
    return act(async () => root.render(<Badges user={{ id: "u1" }} />));
  };

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    celebrate.mockClear();
    server.seen.mockClear();
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("shows what was earned, and one badge in detail", async () => {
    await show({
      earned: [earned("top", 15), earned("first")],
      open: [{ id: "days", have: 16, need: 25, course: null }],
    });
    expect(text()).toContain("738 points, 42 to level 13");
    expect(text()).toContain("2 of 5");
    expect(text()).toContain("16 of 25");
    expect(text()).toContain("9 more active days");
    expect(text()).toContain("Next step40 assignments");
    await act(async () =>
      [...document.querySelectorAll("button")]
        .find((button) => button.textContent.includes("First assignment"))!
        .click(),
    );
    expect(text()).not.toContain("Next step");
    expect(celebrate).not.toHaveBeenCalled();
    expect(server.seen).not.toHaveBeenCalled();
  });

  it("celebrates only the newest, once, and remembers all as seen", async () => {
    const wall = {
      earned: [earned("top", 5, false), earned("tests", 1, false)],
    };
    await show(wall);
    expect(celebrate).toHaveBeenCalledTimes(1);
    expect((celebrate.mock.calls[0]?.[1] as HTMLElement).id).toBe("badge-top");
    expect(server.seen).toHaveBeenCalledWith({ ids: ["top", "tests"] });
    await show({ ...wall });
    expect(celebrate).toHaveBeenCalledTimes(1);
    expect(server.seen).toHaveBeenCalledTimes(1);
  });

  it("starts with the first one for somebody new", async () => {
    await show({
      level: { level: 1, points: 0, startsAt: 0, nextAt: 10 },
      earned: [],
      open: [{ id: "first", have: 0, need: 1, course: null }],
    });
    expect(text()).toContain("10 points to level 2");
    expect(text()).toContain("your first badge is yours");
    expect(text()).toContain("0 of 3");
    expect(document.querySelector("a")?.getAttribute("href")).toBe(
      "/assignments",
    );
  });
});
