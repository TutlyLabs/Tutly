import { describe, expect, it } from "vitest";

import { ROLE_NAMES } from "@tutly/auth/permissions";
import type { Role } from "@tutly/db/browser";

import type { NavFlags } from "./navigation";
import {
  activeLink,
  getAccountLinks,
  getNavigation,
  getTabs,
  pageTitle,
} from "./navigation";
import { getDefaultSidebarItems } from "./sidebar";

/** Their addresses lead to "Reports", "Everybody", the course and the profile. */
const MOVED = [
  "/tutor/glimpse",
  "/tutor/statistics",
  "/tutor/activity",
  "/statistics",
  "/coding-platforms/leaderboard",
];

/** Both addresses lead to "Saved". */
const SAVED = ["/notes", "/bookmarks"];

/** Every page today's menu leads to. Notifications open from the bell. */
const reachable = (role: Role) => [
  ...new Set(
    getDefaultSidebarItems({ role })
      .flatMap((item) => item.items ?? [item])
      .map((item) => item.url)
      .filter((url) => url !== "/notifications")
      .filter((url) => !MOVED.includes(url))
      // A mentor finds the own group in the reports.
      .filter((url) => url !== "/tutor/manage-users" || role !== "MENTOR")
      .map((url) => (SAVED.includes(url) ? "/saved" : url)),
  ),
];

const urls = (role: Role, flags: NavFlags = {}) =>
  getNavigation(role, { league: true, ...flags }).flatMap((group) =>
    group.links.map((link) => link.url),
  );
const everywhere = (role: Role) => [
  ...urls(role),
  ...getAccountLinks(role).map(({ url }) => url),
];

describe("getNavigation", () => {
  it.each(ROLE_NAMES)(
    "keeps every destination of %s reachable once",
    (role) => {
      expect(everywhere(role).sort()).toEqual(reachable(role).sort());
    },
  );

  it("leaves out the schedule while nothing is planned", () => {
    expect(urls("STUDENT", { schedule: false })).toEqual(
      urls("STUDENT").filter((url) => url !== "/schedule"),
    );
  });

  it("leaves out what is only for code in another subject", () => {
    expect(urls("STUDENT", { code: false })).toEqual(
      urls("STUDENT").filter((url) => url !== "/playgrounds"),
    );
  });

  it("has trackers only for a student with a plan of their own", () => {
    const hasTrackers = (role: Role, plan: boolean) =>
      getNavigation(role, { plan })
        .flatMap((group) => group.links)
        .some(({ url }) => url === "/trackers");
    expect(hasTrackers("STUDENT", true)).toBe(true);
    expect(hasTrackers("STUDENT", false)).toBe(false);
    expect(hasTrackers("INSTRUCTOR", true)).toBe(false);
  });

  it("has rooms only where they are switched on", () => {
    const hasRooms = (role: Role, rooms: boolean) =>
      getNavigation(role, { plan: true, rooms })
        .flatMap((group) => group.links)
        .some(({ url }) => url === "/rooms");
    expect(hasRooms("STUDENT", true)).toBe(true);
    expect(hasRooms("STUDENT", false)).toBe(false);
    expect(hasRooms("MENTOR", true)).toBe(false);
  });

  it("puts trackers in the place of assignments without a course", () => {
    const tabs = (course: boolean) =>
      getTabs(getNavigation("STUDENT", { course, plan: true }))
        .slice(0, 3)
        .map(({ url }) => url);
    expect(tabs(true)).toEqual(["/dashboard", "/courses", "/assignments"]);
    expect(tabs(false)).toEqual(["/dashboard", "/courses", "/trackers"]);
  });

  it.each(["STUDENT", "INSTRUCTOR"] as const)(
    "has no ranking for %s where the League is off",
    (role) => {
      const isRanking = (url: string) => /^(\/tutor)?\/leaderboard$/.test(url);
      expect(urls(role).filter(isRanking)).toHaveLength(1);
      expect(urls(role, { league: false }).filter(isRanking)).toEqual([]);
    },
  );

  it("opens with what an instructor needs, and folds the rest", () => {
    const open = getNavigation("INSTRUCTOR", { league: true }).filter(
      ({ folded }) => !folded,
    );
    expect(
      open.flatMap(({ links }) => links.map(({ title }) => title)),
    ).toEqual([
      "Home",
      "Schedule",
      "Courses",
      "Assignments",
      "Submissions",
      "Attendance",
      "Reports",
      "League",
      "Uploaded videos",
      "Community",
      "Playgrounds",
      "Saved",
      "Files",
      "Downloads",
    ]);
    expect(getAccountLinks("INSTRUCTOR")).toHaveLength(1);
    expect(getAccountLinks("STUDENT")).toEqual([]);
  });

  it("never shows staff pages to a learner", () => {
    expect(
      urls("STUDENT").filter((url) => /^\/(tutor|super-admin)/.test(url)),
    ).toEqual([]);
  });

  it("adds the flagged tools for every role", () => {
    for (const role of ROLE_NAMES) {
      const links = getNavigation(role, {
        assistant: true,
        integrations: true,
      }).flatMap((group) => group.links.map((link) => link.url));
      expect(links).toEqual(expect.arrayContaining(["/ai", "/integrations"]));
    }
  });
});

describe("getTabs", () => {
  it.each(ROLE_NAMES)("gives %s four tabs that exist in the menu", (role) => {
    const tabs = getTabs(getNavigation(role)).map((tab) => tab.url);
    expect(tabs).toHaveLength(4);
    expect(urls(role)).toEqual(expect.arrayContaining(tabs));
  });
});

describe("getTabs of a student", () => {
  it.each([
    [true, "/leaderboard"],
    [false, "/community"],
  ])("ends with the League when it is on (%s), else with %s", (league, url) => {
    const tabs = getTabs(getNavigation("STUDENT", { league }));
    expect(tabs.map((tab) => tab.url)).toEqual([
      "/dashboard",
      "/courses",
      "/assignments",
      url,
    ]);
  });
});

describe("activeLink", () => {
  it.each(["/focus", "/your-week"])("shows %s as a part of the home", (page) =>
    expect(activeLink(getNavigation("STUDENT"), page)?.url).toBe("/dashboard"),
  );

  const groups = getNavigation("INSTRUCTOR");
  it("prefers the most specific page", () => {
    expect(activeLink(groups, "/tutor/assignments/submissions")?.url).toBe(
      "/tutor/assignments/submissions",
    );
    expect(activeLink(groups, "/tutor/assignments/student")?.url).toBe(
      "/tutor/assignments",
    );
  });
  it("keeps staff in their own list when they open an assignment", () => {
    expect(activeLink(groups, "/assignments/detail")?.url).toBe(
      "/tutor/assignments",
    );
    expect(
      activeLink(getNavigation("STUDENT"), "/assignments/detail")?.url,
    ).toBe("/assignments");
  });
  it("matches whole path segments only", () => {
    expect(activeLink(groups, "/courses-archive")).toBeUndefined();
    expect(activeLink(groups, "/courses/class")?.url).toBe("/courses");
  });
});

describe("pageTitle", () => {
  const groups = getNavigation("STUDENT");
  it.each([
    ["/courses", { title: "Courses" }],
    ["/courses/detail", { title: "Courses", back: "/courses" }],
    ["/sessions", { title: "Sign-in" }],
    ["/profile", { title: "Profile" }],
  ])("names %s", (pathname, expected) => {
    expect(pageTitle(groups, pathname)).toEqual(expected);
  });
});
