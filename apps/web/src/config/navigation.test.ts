import { describe, expect, it } from "vitest";

import { ROLE_NAMES } from "@tutly/auth/permissions";
import type { Role } from "@tutly/db/browser";

import { activeUrl, getNavigation, getTabs } from "./navigation";

const SHARED = [
  "/dashboard",
  "/schedule",
  "/community",
  "/courses",
  "/notes",
  "/bookmarks",
  "/drive",
  "/downloads",
  "/playgrounds",
];
const MENTOR = [
  ...SHARED,
  "/tutor/assignments",
  "/tutor/assignments/submissions",
  "/tutor/leaderboard",
  "/tutor/attendance",
  "/tutor/glimpse",
  "/tutor/statistics",
  "/tutor/report",
  "/tutor/activity",
  "/tutor/manage-users",
];
const INSTRUCTOR = [...MENTOR, "/tutor/video-runs", "/tutor/api-keys"];

/** Every destination a role could reach before the sections were regrouped. */
const REACHABLE: Record<Role, string[]> = {
  STUDENT: [
    ...SHARED,
    "/assignments",
    "/leaderboard",
    "/coding-platforms/leaderboard",
    "/statistics",
  ],
  MENTOR,
  INSTRUCTOR,
  ADMIN: INSTRUCTOR,
  SUPER_ADMIN: [
    "/super-admin",
    "/super-admin/organizations",
    "/super-admin/users",
    "/super-admin/domains",
  ],
};

const urls = (role: Role) =>
  getNavigation(role).flatMap((group) => group.links.map((link) => link.url));

describe("getNavigation", () => {
  it.each(ROLE_NAMES)(
    "keeps every destination of %s reachable once",
    (role) => {
      expect([...urls(role)].sort()).toEqual([...REACHABLE[role]].sort());
    },
  );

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

describe("activeUrl", () => {
  const groups = getNavigation("INSTRUCTOR");
  it("prefers the most specific page", () => {
    expect(activeUrl(groups, "/tutor/assignments/submissions")).toBe(
      "/tutor/assignments/submissions",
    );
    expect(activeUrl(groups, "/tutor/assignments/student")).toBe(
      "/tutor/assignments",
    );
  });
  it("matches whole path segments only", () => {
    expect(activeUrl(groups, "/courses-archive")).toBeUndefined();
    expect(activeUrl(groups, "/courses/class")).toBe("/courses");
  });
});
