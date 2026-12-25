import { describe, expect, it } from "vitest";

import type { FeatureTarget } from "./features";
import { resolveFeature } from "./features";

const target: FeatureTarget = {
  role: "STUDENT",
  organizationId: "org-1",
  courseId: "course-1",
};
const flag = (courseIds: string[], organizationIds: string[] = []) => ({
  enabled: true,
  allowedRoles: [],
  courseIds,
  organizationIds,
});

describe("resolveFeature", () => {
  it("is off without a flag, and after a release alone", () => {
    expect(resolveFeature(undefined, target)).toBe(false);
    expect(resolveFeature(flag([]), target)).toBe(false);
  });

  it.each([
    ["this course", flag(["course-1"]), true],
    ["another course", flag(["course-2"]), false],
    ["this organisation", flag([], ["org-1"]), true],
    ["another organisation", flag([], ["org-2"]), false],
  ])("listing %s", (_, listed, expected) => {
    expect(resolveFeature(listed, target)).toBe(expected);
    expect(resolveFeature({ ...listed, enabled: false }, target)).toBe(false);
  });

  it("respects the roles on the flag", () => {
    const staffOnly = {
      ...flag(["course-1"]),
      allowedRoles: ["ADMIN" as const],
    };
    expect(resolveFeature(staffOnly, target)).toBe(false);
    expect(resolveFeature(staffOnly, { ...target, role: "ADMIN" })).toBe(true);
  });

  it("never matches a missing organisation or course", () => {
    const nobody = { role: "STUDENT" as const, organizationId: null };
    expect(resolveFeature(flag(["course-1"], ["org-1"]), nobody)).toBe(false);
  });
});
