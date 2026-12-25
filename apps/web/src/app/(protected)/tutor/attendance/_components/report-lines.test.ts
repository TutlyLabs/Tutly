import { describe, expect, it } from "vitest";

import { clockTime, toPresentFrom, toReportLines } from "./report-lines";

describe("toReportLines", () => {
  it("reads the rows of a meeting report", () => {
    const from = new Date("2026-07-15T12:30:00Z");
    expect(
      toReportLines([
        {
          Name: " Rohan ",
          UserEmail: "rohan@home.test",
          JoinTime: from,
          LeaveTime: "07/15/2026 07:01:00 PM",
          Duration: "61",
        },
      ]),
    ).toEqual([
      {
        name: "Rohan",
        email: "rohan@home.test",
        minutes: 61,
        from,
        to: new Date(2026, 6, 15, 19, 1),
      },
    ]);
  });

  it("copes with empty cells and skips rows without a name", () => {
    expect(
      toReportLines([{ Name: "" }, {}, { Name: 24, Duration: "" }]),
    ).toEqual([{ name: "24", email: "", minutes: 0, from: null, to: null }]);
  });
});

describe("toPresentFrom", () => {
  it("takes whole minutes from 1 to 600 and changes none of them", () => {
    expect(["5", "55", "1", "600"].map(toPresentFrom)).toEqual([5, 55, 1, 600]);
    for (const typed of ["", "0", "-5", "601", "40.5", "e"])
      expect(toPresentFrom(typed)).toBeNull();
  });
});

describe("clockTime", () => {
  it("shows a moment on the viewer's clock and leaves other text alone", () => {
    const at = "2026-07-15T12:30:00.000Z";
    expect(clockTime(at)).toBe(new Date(at).toLocaleString());
    expect(clockTime("06:01:00 PM")).toBe("06:01:00 PM");
    expect(clockTime(null)).toBe("");
  });
});
