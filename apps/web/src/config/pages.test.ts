import { describe, expect, it } from "vitest";

import { getNavigation } from "./navigation";
import { findPages } from "./pages";

const urls = (role: "STUDENT" | "INSTRUCTOR", typed?: string) =>
  findPages(getNavigation(role), typed).map(({ url }) => url);

describe("pages in the search", () => {
  it("lists every page of the menu, and those of the account", () => {
    const menu = getNavigation("STUDENT")
      .flatMap(({ links }) => links)
      .filter(({ phoneOnly }) => !phoneOnly)
      .map(({ url }) => url);
    expect(urls("STUDENT")).toEqual([
      ...menu,
      "/notifications",
      "/profile",
      "/change-password",
    ]);
  });

  it.each([
    ["Assign", "/assignments"],
    ["homework", "/assignments"],
    ["edit prof", "/profile"],
    ["leetcode", "/coding-platforms/leaderboard"],
    ["doubts", "/community"],
  ])("finds %s", (typed, url) => {
    expect(urls("STUDENT", typed)).toEqual([url]);
  });

  it("puts the name of a page before what else it is known as", () => {
    expect(urls("INSTRUCTOR", "re")).toEqual([
      "/tutor/report",
      "/tutor/assignments/submissions",
    ]);
  });

  it("looks only at the beginning of a word", () => {
    expect(urls("STUDENT", "oard")).toEqual([]);
  });

  it("leads staff from an old name to the new page", () => {
    expect(urls("INSTRUCTOR", "glimpse")).toEqual(["/tutor/report"]);
    expect(urls("STUDENT", "glimpse")).toEqual([]);
  });
});
