// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { League as LeagueData } from "./words";
import { League } from "./League";

/** What each query answers. A missing one is still loading. */
const answers = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const seen = vi.hoisted(() => vi.fn());

vi.mock("@/trpc/react", () => {
  const nothing = { invalidate: () => Promise.resolve() };
  const query = (name: string) => ({
    useQuery: (_: unknown, options?: { enabled?: boolean }) => {
      if (options?.enabled === false) return { data: undefined };
      return { data: answers.current[name], isPending: false, isError: false };
    },
  });
  return {
    api: {
      useUtils: () => ({
        league: { ...nothing, lastResult: nothing },
        engagement: { settings: nothing },
      }),
      features: { mine: query("features") },
      menu: { student: query("menu") },
      engagement: {
        points: query("points"),
        history: query("awards"),
        settings: query("settings"),
        updateSettings: {
          useMutation: () => ({ mutate: vi.fn(), isPending: false }),
        },
      },
      league: {
        current: query("league"),
        lastResult: query("lastResult"),
        history: query("history"),
        ownGroup: query("ownGroup"),
        courseStanding: query("courseStanding"),
        markResultSeen: {
          useMutation: () => ({ mutate: seen, isPending: false }),
        },
      },
    },
  };
});

const BRONZE = { level: 1, name: "Bronze" as const };
const summary = {
  weekKey: "2026-12-14",
  endsAt: new Date("2026-12-20T18:30:00Z"),
  points: 0,
  tier: BRONZE,
  nextTier: { level: 2, name: "Silver" as const },
};
const people = (count: number, own: number) =>
  Array.from({ length: count }, (_, index) => ({
    key: `u${index}`,
    place: index + 1,
    name: `Student ${index + 1}`,
    image: null,
    points: (count - index) * 5,
    isMe: index === own,
    student: null,
    tier: BRONZE,
    movement: index === own ? 2 : null,
  }));

describe("the League page", () => {
  let root: Root;
  const text = () => document.body.textContent ?? "";
  const show = async (league: LeagueData, more: object = {}) => {
    answers.current = {
      league,
      features: [
        {
          courseId: "c1",
          features: ["engagement.league", "engagement.points"],
        },
      ],
      points: {
        thisWeek: league.points,
        lifetime: 80,
        bestWeek: { weekKey: "2026-12-07", points: 45 },
        ways: [
          {
            kind: "ASSIGNMENT_SUBMITTED",
            points: 10,
            perDay: 5,
            countsThisWeek: true,
          },
        ],
      },
      awards: { items: [], nextCursor: null },
      lastResult: null,
      history: { items: [], nextCursor: null },
      ...more,
    };
    await act(async () => root.render(<League />));
  };

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-12-16T06:30:00Z"),
    });
    seen.mockClear();
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("ranks a full group, with the line where moving up ends", async () => {
    await show({
      ...summary,
      points: 20,
      status: "JOINED",
      standing: {
        movingUp: 4,
        me: { place: 7, movement: 2, toNextPlace: 5, toMoveUp: 15 },
        rows: people(10, 6),
      },
    });
    expect(text()).toContain("Bronze league");
    expect(text()).toContain("Ends Sunday, 11:59 pm. Top 4 move up to Silver.");
    expect(text()).toContain("7th of 10, up 2 places");
    expect(text()).toContain(
      "5 points behind Student 6. 15 points to the top 4.",
    );
    // The first three stand on cards, the others in the list, nobody twice.
    expect(text().match(/Student 4/g)).toHaveLength(1);
    expect(document.querySelectorAll("img[src*=medals]")).toHaveLength(3);
    const list = [...document.querySelectorAll("ol")].at(-1)!;
    expect(list.textContent.indexOf("Top 4 move up")).toBeGreaterThan(
      list.textContent.indexOf("Student 4"),
    );
    expect(list.textContent.indexOf("Top 4 move up")).toBeLessThan(
      list.textContent.indexOf("Student 5"),
    );
  });

  it("looks right with five, where nobody moves up", async () => {
    await show({
      ...summary,
      points: 5,
      status: "JOINED",
      standing: {
        movingUp: 0,
        me: { place: 5, movement: null, toNextPlace: 5, toMoveUp: null },
        rows: people(5, 4),
      },
    });
    expect(text()).toContain("5th of 5");
    expect(text()).not.toContain("move up");
    expect(text()).toContain("You");
  });

  it.each([
    [
      { status: "TOO_FEW", joined: 4, needed: 5, points: 20 },
      ["One more student and the league starts", "It needs five students"],
    ],
    [
      { status: "TOO_FEW", joined: 2, needed: 5, points: 1 },
      ["Three more students and the league starts"],
    ],
    [{ status: "NOT_JOINED" }, ["Your first points take you in"]],
    [{ status: "HIDDEN", points: 12 }, ["You are hidden", "Show me again"]],
    [{ status: "PAUSED" }, ["No league this week", "Your college is closed"]],
    [
      { status: "NOT_OPEN", goodWeeks: 1, neededWeeks: 2, neededPlayers: 10 },
      [
        "The league has not opened yet",
        "10 students of your college earn points in two weeks in a row",
        "1 of 2 weeks done",
        "Your best week: 45 points, in the week of 7 December",
      ],
    ],
  ])("explains %o", async (state, expected) => {
    await show({ ...summary, ...state } as LeagueData);
    for (const words of expected) expect(text()).toContain(words);
    expect(document.querySelectorAll("img[src*=medals]")).toHaveLength(0);
  });

  it("shows last week once, and the weeks before", async () => {
    const week = {
      weekKey: "2026-12-07",
      tier: BRONZE,
      place: 2,
      points: 45,
      groupSize: 12,
      movedUpTo: { level: 2, name: "Silver" as const },
    };
    await show(
      { ...summary, status: "NOT_JOINED" },
      {
        lastResult: { result: week, podium: [], isSeen: false },
        history: { items: [week], nextCursor: null },
      },
    );
    expect(text()).toContain("You came 2nd of 12 with 45 points and moved up");
    expect(text()).toContain("Past weeks");
    await act(async () =>
      [...document.querySelectorAll("button")]
        .find((button) => button.textContent === "Close")!
        .click(),
    );
    expect(seen).toHaveBeenCalledWith({ weekKey: "2026-12-07" });
  });

  it("ranks only the week, beside it are two lines about the student", async () => {
    const running: LeagueData = {
      ...summary,
      points: 20,
      status: "JOINED",
      standing: {
        movingUp: 4,
        me: { place: 4, movement: 0, toNextPlace: 5, toMoveUp: 0 },
        rows: people(8, 3),
      },
    };
    await show(running, {
      ownGroup: { average: 31.4, lastWeek: 28 },
      courseStanding: { kind: "LOWER_HALF", toMiddle: 24 },
    });
    expect(text()).toContain("Your group31.4 points each. Last week 28.");
    expect(text()).toContain("24 points to the middle.");
    expect(text()).toContain("An assignment brings 10 points.");
    expect(text()).not.toMatch(/mentor|upper|lower/i);
    // The week is the only list of people.
    expect(document.querySelector("aside")!.textContent).not.toContain(
      "Student",
    );
  });

  it("says nothing about code to whoever does not learn it", async () => {
    const study = {
      kind: "STUDY",
      points: 5,
      perDay: 1,
      countsThisWeek: true,
    };
    const points = { thisWeek: 0, bestWeek: null, ways: [study] };
    const notJoined: LeagueData = { ...summary, status: "NOT_JOINED" };
    await show(notJoined, { points });
    expect(text()).toContain("or write notes or code for ten minutes");
    await show(notJoined, { points, menu: { usesCode: false } });
    expect(text()).toContain("or write notes for ten minutes");
    expect(text()).toContain("Ten minutes of notes");
    expect(text()).not.toMatch(/code/i);
  });
});
