import { describe, expect, it } from "vitest";

import { getQuietHours, nextPushTime } from "./quiet-hours";

const quiet = getQuietHours({} as NodeJS.ProcessEnv);
const at = (time: string) => new Date(`2026-12-26T${time}+05:30`);
const next = (time: string, random = 0) =>
  nextPushTime(at(time), quiet, () => random);

describe("nextPushTime", () => {
  it("sends at once during the day in India", () => {
    for (const time of ["08:00:00", "12:30:00", "21:59:59"]) {
      expect(next(time)).toEqual(at(time));
    }
  });

  it("holds until eight in the morning", () => {
    expect(next("22:00:00")).toEqual(new Date("2026-12-27T08:00:00+05:30"));
    expect(next("23:59:59")).toEqual(new Date("2026-12-27T08:00:00+05:30"));
    expect(next("00:00:00")).toEqual(at("08:00:00"));
    expect(next("07:59:59")).toEqual(at("08:00:00"));
  });

  it("spreads the morning over a quarter of an hour", () => {
    expect(next("03:00:00", 0.999).getTime()).toBeLessThan(
      at("08:15:00").getTime(),
    );
    expect(next("03:00:00", 0.5)).toEqual(at("08:07:30"));
  });
});

describe("getQuietHours", () => {
  it("can be changed by the environment", () => {
    const env = {
      PUSH_QUIET_HOURS: "13:00-14:30",
      PUSH_TIMEZONE: "UTC",
    } as unknown as NodeJS.ProcessEnv;
    const custom = getQuietHours(env);
    expect(custom).toEqual({ start: 780, end: 870, timezone: "UTC" });
    const lunch = new Date("2026-12-26T13:10:00Z");
    expect(nextPushTime(lunch, custom, () => 0)).toEqual(
      new Date("2026-12-26T14:30:00Z"),
    );
  });

  it("falls back to the default when the value cannot be read", () => {
    const env = { PUSH_QUIET_HOURS: "late" } as unknown as NodeJS.ProcessEnv;
    expect(getQuietHours(env)).toEqual(quiet);
  });
});
