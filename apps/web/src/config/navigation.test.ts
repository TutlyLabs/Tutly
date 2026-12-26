import { describe, expect, it } from "vitest";

import { ROLE_NAMES } from "@tutly/auth/permissions";
import type { Role } from "@tutly/db/browser";

import {
  activeLink,
  getAccountLinks,
  getNavigation,
  getTabs,
  pageTitle,
} from "./navigation";
import { getDefaultSidebarItems } from "./sidebar";

/** Their addresses lead to "Reports", for students to the course. */
const MOVED = ["/tutor/glimpse", "/tutor/statistics", "/statistics"];

/** Every page today's menu leads to. Notifications open from the bell. */
const reachable = (role: Role) =>
  getDefaultSidebarItems({ role })
    .flatMap((item) => item.items ?? [item])
    .map((item) => item.url)
    .filter((url) => url !== "/notifications")
    .filter((url) => !MOVED.includes(url));

const urls = (role: Role) =>
  getNavigation(role).flatMap((group) => group.links.map((link) => link.url));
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
    const links = getNavigation("STUDENT", { schedule: false });
    expect(
      links.flatMap((group) => group.links).map((link) => link.url),
    ).toEqual(urls("STUDENT").filter((url) => url !== "/schedule"));
  });

  it("leaves out what is only for code in another subject", () => {
    const links = getNavigation("STUDENT", { code: false });
    expect(
      links.flatMap((group) => group.links).map((link) => link.url),
    ).toEqual(
      urls("STUDENT").filter(
        (url) =>
          !["/playgrounds", "/coding-platforms/leaderboard"].includes(url),
      ),
    );
  });

  it("leads to the exercises once there are some", () => {
    for (const role of ["STUDENT", "INSTRUCTOR", "MENTOR"] as const) {
      const links = getNavigation(role, { exercises: true })
        .flatMap((group) => group.links)
        .map((link) => link.url);
      expect(links.filter((url) => !urls(role).includes(url))).toEqual([
        "/exercises",
      ]);
    }
  });

  it("says League where one is switched on", () => {
    const names = (role: "STUDENT" | "INSTRUCTOR", league: boolean) =>
      getNavigation(role, { league })
        .flatMap((group) => group.links)
        .filter(({ url }) => url.endsWith("/leaderboard"))
        .map(({ title }) => title);
    expect(names("STUDENT", true)).toContain("League");
    expect(names("INSTRUCTOR", true)).toEqual(["League"]);
    expect(names("STUDENT", false)).toContain("Leaderboard");
    expect(names("STUDENT", false)).not.toContain("League");
  });

  it("opens with what an instructor needs, and folds the rest", () => {
    const open = getNavigation("INSTRUCTOR").filter(({ folded }) => !folded);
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
      "Leaderboard",
      "Community",
      "Notes",
      "Drive",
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

describe("activeLink", () => {
  const groups = getNavigation("INSTRUCTOR");
  it("prefers the most specific page", () => {
    expect(activeLink(groups, "/tutor/assignments/submissions")?.url).toBe(
      "/tutor/assignments/submissions",
    );
    expect(activeLink(groups, "/tutor/assignments/student")?.url).toBe(
      "/tutor/assignments",
    );
  });
  it("leads from a test or an exercise back to the assignments", () => {
    expect(activeLink(groups, "/tests/detail")?.url).toBe("/tutor/assignments");
    const student = getNavigation("STUDENT");
    expect(activeLink(student, "/tests/write")?.url).toBe("/assignments");
    expect(activeLink(student, "/exercises/solve")?.url).toBe("/assignments");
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
    ["/coding-platforms/leaderboard", { title: "Coding profiles" }],
    ["/change-password", { title: "Password" }],
    ["/profile", { title: "Profile" }],
  ])("names %s", (pathname, expected) => {
    expect(pageTitle(groups, pathname)).toEqual(expected);
  });
});
