import { describe, expect, it } from "vitest";

import type { FeatureTarget } from "./features";
import { resolveFeature } from "./features";

const target: FeatureTarget = {
  role: "STUDENT",
  organizationId: "org-1",
  courseId: "course-1",
};
const org = (enabled: boolean, organizationId = "org-1") => ({
  organizationId,
  courseId: null,
  enabled,
});
const course = (enabled: boolean, courseId = "course-1") => ({
  organizationId: null,
  courseId,
  enabled,
});
const flag = (scopes: ReturnType<typeof org | typeof course>[]) => ({
  enabled: true,
  allowedRoles: [],
  scopes,
});

describe("resolveFeature", () => {
  it("is off without a flag, and after a release alone", () => {
    expect(resolveFeature(undefined, target)).toBe(false);
    expect(resolveFeature(flag([]), target)).toBe(false);
  });

  it.each([
    ["organisation on", [org(true)], true],
    ["course on", [course(true)], true],
    ["organisation on, course off", [org(true), course(false)], false],
    ["organisation off, course on", [org(false), course(true)], false],
    ["another organisation on", [org(true, "org-2")], false],
    ["another course on", [course(true, "course-2")], false],
  ])("%s", (_, scopes, expected) => {
    expect(resolveFeature(flag(scopes), target)).toBe(expected);
  });

  it("can be stopped everywhere at once", () => {
    const on = flag([org(true), course(true)]);
    expect(resolveFeature({ ...on, enabled: false }, target)).toBe(false);
  });

  it("respects the roles on the flag", () => {
    const staffOnly = {
      ...flag([org(true)]),
      allowedRoles: ["ADMIN" as const],
    };
    expect(resolveFeature(staffOnly, target)).toBe(false);
    expect(resolveFeature(staffOnly, { ...target, role: "ADMIN" })).toBe(true);
  });

  it("never matches a missing organisation or course", () => {
    const nobody = { role: "STUDENT" as const, organizationId: null };
    expect(resolveFeature(flag([course(true)]), nobody)).toBe(false);
    expect(resolveFeature(flag([org(true)]), nobody)).toBe(false);
  });
});
