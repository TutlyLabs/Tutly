import { describe, expect, it } from "vitest";

import { nightUntil, roomPhase } from "./rooms";

const at = (time: string) => new Date(`2026-12-16T${time}+05:30`);

describe("the timer of a room", () => {
  it("runs, then rests, and waits after that", () => {
    const timer = {
      startedAt: at("19:00:00"),
      endsAt: at("19:25:00"),
      restSec: 300,
    };
    const phases = ["19:24:59", "19:25:00", "19:29:59", "19:30:00"].map(
      (time) => roomPhase(timer, at(time)),
    );
    expect(phases).toEqual(["RUNS", "REST", "REST", "READY"]);
    expect(
      roomPhase(
        { startedAt: null, endsAt: null, restSec: 300 },
        at("19:00:00"),
      ),
    ).toBe("WAITING");
  });
});

describe("the night", () => {
  it("goes from 10 pm to 6 am in India", () => {
    expect(nightUntil(at("21:59:59"))).toBeNull();
    expect(nightUntil(at("22:00:00"))).toEqual(
      new Date("2026-12-17T06:00:00+05:30"),
    );
    expect(nightUntil(at("00:00:00"))).toEqual(at("06:00:00"));
    expect(nightUntil(at("05:59:59"))).toEqual(at("06:00:00"));
    expect(nightUntil(at("06:00:00"))).toBeNull();
  });
});
