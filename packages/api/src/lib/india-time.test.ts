import { describe, expect, it } from "vitest";

import { parseIndiaTime } from "./india-time";

const SIX_PM = new Date("2026-12-16T12:30:00.000Z");

describe("parseIndiaTime", () => {
  it.each(["2026-12-16T18:00", "2026-12-16T18:00:00", "2026-12-16T18:00:00.0"])(
    "reads %s as India time",
    (value) => {
      expect(parseIndiaTime(value)).toEqual(SIX_PM);
    },
  );

  it.each([
    "2026-12-16T12:30:00.000Z",
    "2026-12-16T18:00:00+05:30",
    "2026-12-16T07:30:00-0500",
  ])("keeps the moment of %s", (value) => {
    expect(parseIndiaTime(value)).toEqual(SIX_PM);
  });

  it("leaves days alone", () => {
    expect(parseIndiaTime("2026-12-16")).toEqual(new Date("2026-12-16"));
  });
});
