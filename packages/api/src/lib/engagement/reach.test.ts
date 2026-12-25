import { describe, expect, it } from "vitest";

import { resolveFeature } from "./features";
import { isInReach, isNowhere, reachOf } from "./reach";

const FEATURE = "engagement.points" as const;

const databaseWith = (flags: object[]) =>
  ({
    featureFlag: { findMany: () => Promise.resolve(flags) },
  }) as unknown as Parameters<typeof reachOf>[0];

describe("reachOf", () => {
  const yesNo = [true, false];
  const cases = yesNo.flatMap((org) =>
    yesNo.flatMap((course) =>
      yesNo.flatMap((enabled) =>
        yesNo.flatMap((staffOnly) =>
          ["org", null].map((organizationId) => ({
            org,
            course,
            enabled,
            staffOnly,
            organizationId,
          })),
        ),
      ),
    ),
  );

  it.each(cases)(
    "agrees with resolveFeature: org $org, course $course, enabled $enabled, staff only $staffOnly, in $organizationId",
    async ({ org, course, enabled, staffOnly, organizationId }) => {
      const flag = {
        key: FEATURE,
        enabled,
        allowedRoles: staffOnly ? ["INSTRUCTOR" as const] : [],
        courseIds: course ? ["course"] : [],
        organizationIds: org ? ["org"] : [],
      };
      const db = databaseWith(enabled ? [flag] : []);
      const reach = (await reachOf(db, organizationId, [FEATURE]))[FEATURE];
      for (const courseId of ["course", "other", null]) {
        const target = { role: "STUDENT" as const, organizationId, courseId };
        expect(isInReach(reach, courseId)).toBe(resolveFeature(flag, target));
      }
    },
  );

  it("is nowhere without the feature", async () => {
    const reach = await reachOf(databaseWith([]), "org", [FEATURE]);
    expect(isNowhere(reach[FEATURE])).toBe(true);
  });
});
