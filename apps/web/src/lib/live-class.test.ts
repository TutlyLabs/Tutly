import { describe, expect, it } from "vitest";

import { getLiveStatus, showsLiveBanner } from "./live-class";

const now = new Date("2026-12-17T14:00:00Z");
const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

describe("getLiveStatus", () => {
  it.each([
    ["upcoming", at(10), at(70)],
    ["live", at(0), at(60)],
    ["live", at(-60), at(0)],
    ["ended", at(-90), at(-1)],
    ["upcoming", null, null],
    ["upcoming", at(-90), null],
  ])("is %s", (status, start, end) => {
    expect(getLiveStatus(start, end, now)).toBe(status);
  });
});

describe("showsLiveBanner", () => {
  const live = (start: number, end: number) => ({
    classType: "LIVE",
    startTime: at(start),
    endTime: at(end),
  });

  it("gives way to the recording after the class", () => {
    expect(showsLiveBanner(live(-90, -30), true, now)).toBe(false);
  });

  it("stays while there is no recording", () => {
    expect(showsLiveBanner(live(-90, -30), false, now)).toBe(true);
  });

  it("stays before and during the class, even with a video attached", () => {
    expect(showsLiveBanner(live(30, 90), true, now)).toBe(true);
    expect(showsLiveBanner(live(-30, 30), true, now)).toBe(true);
  });

  it("never shows for a recorded class", () => {
    const recorded = { classType: "RECORDED", startTime: null, endTime: null };
    expect(showsLiveBanner(recorded, false, now)).toBe(false);
  });
});
