import { describe, expect, it } from "vitest";

import type { Viewer, Visibility } from "./audience";
import {
  audienceOf,
  isUnder18,
  PROFILE_SECTIONS,
  visibleSections,
} from "./audience";
import { handleProblem, normalizeHandle, suggestHandles } from "./handle";

const USERNAME = "21CS0042";
const now = new Date("2026-12-26T00:00:00Z");
const born = (day: string) => new Date(`${day}T00:00:00Z`);

describe("handles", () => {
  it.each(["asha-rao", "asha", "asha2", "a-b-c", "x".repeat(30)])(
    "accept %s",
    (handle) => expect(handleProblem(handle, USERNAME)).toBeNull(),
  );

  it.each([
    ["ab", "LENGTH"],
    ["x".repeat(31), "LENGTH"],
    ["asha_rao", "CHARACTERS"],
    ["-asha", "CHARACTERS"],
    ["asha-", "CHARACTERS"],
    ["asha--rao", "CHARACTERS"],
    ["Asha", "CHARACTERS"],
    ["आशा", "CHARACTERS"],
    ["admin", "RESERVED"],
    ["21cs0042", "CONTAINS_USERNAME"],
    ["asha-21cs0042", "CONTAINS_USERNAME"],
    ["asha-21-cs-0042", "CONTAINS_USERNAME"],
  ])("refuse %s: %s", (handle, problem) => {
    expect(handleProblem(handle, USERNAME)).toBe(problem);
  });

  it("are compared in lower case", () => {
    expect(normalizeHandle("  Asha-Rao ")).toBe("asha-rao");
  });

  it("are suggested from the name, never from the username", () => {
    expect(suggestHandles("Asha Rao", USERNAME).slice(0, 3)).toEqual([
      "asha-rao",
      "asharao",
      "asha-r",
    ]);
    expect(suggestHandles("José", USERNAME)[0]).toBe("jose");
    expect(suggestHandles("ఆశా రావు", USERNAME)).toEqual([]);
    expect(suggestHandles("Asha Rao", "asha")).toEqual([]);
    const long = suggestHandles("Venkata Satyanarayana Raghavendra", USERNAME);
    expect(long.length).toBeGreaterThanOrEqual(3);
    for (const idea of long) expect(handleProblem(idea, USERNAME)).toBeNull();
  });
});

describe("being under 18", () => {
  it.each([
    ["no birth date", null, false],
    ["18 today", born("2008-12-26"), false],
    ["18 tomorrow", born("2008-12-27"), true],
  ])("%s", (_, dateOfBirth, expected) => {
    expect(isUnder18(dateOfBirth, now)).toBe(expected);
  });
});

describe("who sees what", () => {
  const person = (
    profile: Partial<NonNullable<Visibility["profile"]>> = {},
    isProfilePublic = true,
  ): Visibility => ({
    isProfilePublic,
    profile: {
      audience: "COLLEGE",
      hiddenSections: [],
      restrictedAt: null,
      dateOfBirth: null,
      ...profile,
    },
  });
  const anyone = person({ audience: "ANYONE" });
  const sees = (viewer: Viewer, of: Visibility) =>
    visibleSections(viewer, of, now);

  it("keeps a page nobody has touched inside the college", () => {
    for (const untouched of [person(), { ...person(), profile: null }]) {
      expect(audienceOf(untouched, now)).toBe("COLLEGE");
      expect(sees("ANYONE", untouched)).toBeNull();
      expect(sees("COLLEGE", untouched)).toEqual(new Set(PROFILE_SECTIONS));
    }
  });

  it.each([
    ["anyone", anyone, "ANYONE"],
    ["switched off", { ...anyone, isProfilePublic: false }, "ONLY_ME"],
    [
      "restricted by staff",
      person({ audience: "ANYONE", restrictedAt: now }),
      "COLLEGE",
    ],
    [
      "under 18 by birth date",
      person({ audience: "ANYONE", dateOfBirth: born("2010-01-01") }),
      "COLLEGE",
    ],
  ])("%s", (_, of, expected) => {
    expect(audienceOf(of, now)).toBe(expected);
  });

  it("hides what the owner holds back from everyone but staff", () => {
    const of = person({ audience: "ANYONE", hiddenSections: ["projects"] });
    expect(sees("ANYONE", of)?.has("projects")).toBe(false);
    expect(sees("COLLEGE", of)?.has("projects")).toBe(false);
    expect(sees("STAFF", of)?.has("projects")).toBe(true);
    expect(sees("SELF", of)?.has("projects")).toBe(true);
  });

  it("keeps activity and links of someone under 18 from other students", () => {
    const young = person({ dateOfBirth: born("2010-01-01") });
    expect(sees("COLLEGE", young)?.has("activity")).toBe(false);
    expect(sees("COLLEGE", young)?.has("links")).toBe(false);
    expect(sees("COLLEGE", young)?.has("projects")).toBe(true);
  });

  it("never shows a stranger more than a closer viewer", () => {
    const order: Viewer[] = ["ANYONE", "COLLEGE", "STAFF", "SELF"];
    for (const audience of ["COLLEGE", "ANYONE"] as const)
      for (const isPublic of [true, false])
        for (const restrictedAt of [null, now])
          for (const dateOfBirth of [null, born("2010-01-01")])
            for (const hiddenSections of [[], [...PROFILE_SECTIONS]]) {
              const of = person(
                { audience, restrictedAt, dateOfBirth, hiddenSections },
                isPublic,
              );
              const seen = order.map((viewer) => [...(sees(viewer, of) ?? [])]);
              for (let i = 1; i < seen.length; i++)
                expect(seen[i]).toEqual(
                  expect.arrayContaining(seen[i - 1] ?? []),
                );
              if (!isPublic || restrictedAt || dateOfBirth)
                expect(sees("ANYONE", of)).toBeNull();
            }
  });
});
