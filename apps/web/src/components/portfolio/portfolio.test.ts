import { describe, expect, it } from "vitest";

import { githubLink, lastMonth, period, webLink } from "./types";
import { weeksOf } from "./Year";

describe("links people have typed", () => {
  it("open only when they lead to a website", () => {
    expect(webLink("ananya.example")).toBe("https://ananya.example/");
    expect(webLink("http://a.example/x")).toBe("http://a.example/x");
    for (const typed of ["", "javascript:alert(1)", "data:text/html,x", "a b"])
      expect(webLink(typed)).toBeNull();
  });

  it("take a name on GitHub or a whole address", () => {
    expect(githubLink("@meera")).toBe("https://github.com/meera");
    expect(githubLink("github.com/meera")).toBe("https://github.com/meera");
    expect(githubLink("")).toBeNull();
  });
});

describe("dates", () => {
  it("are as short as they can be", () => {
    const now = new Date("2026-12-26T00:00:00Z");
    expect(lastMonth(new Date("2026-10-10"), now)).toBe("October");
    expect(lastMonth(new Date("2025-10-10"), now)).toBe("October 2025");
    expect(period("2026-05-04", "2026-07-20")).toBe("May to July 2026");
    expect(period("2025-01-04", "2026-03-20")).toBe(
      "January 2025 to March 2026",
    );
    expect(period("2026-05-04", "2026-05-20")).toBe("May 2026");
    expect(period("2026-05-04", "")).toBe("Since May 2026");
    expect(period("", "")).toBe("");
  });
});

it("puts every day of the year into its week", () => {
  const weeks = weeksOf({
    from: "2025-12-27",
    days: [
      { day: "2025-12-27", amount: 1 },
      { day: "2026-12-26", amount: 3 },
    ],
    activeDays: 2,
    isStrong: false,
    longestRun: 1,
  });
  const days = weeks.flatMap((week) => week.days);
  expect(days.filter((amount) => amount !== null)).toHaveLength(365);
  // Weeks start on Monday, 27 December 2025 is a Saturday.
  expect(weeks[0]?.days).toEqual([null, null, null, null, null, 1, 0]);
  expect(weeks.at(-1)?.days[5]).toBe(3);
  expect(weeks.flatMap((week) => week.month ?? [])).toHaveLength(12);
});
