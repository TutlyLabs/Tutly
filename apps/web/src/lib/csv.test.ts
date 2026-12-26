import { describe, expect, it } from "vitest";

import { toCsv } from "./csv";

describe("toCsv", () => {
  it("keeps commas, quotes and line breaks inside their cell", () => {
    expect(
      toCsv([
        ["Name", "Points"],
        ['Rao, "Anu"', 12],
        ["Two\nlines", null],
      ]),
    ).toBe('Name,Points\r\n"Rao, ""Anu""",12\r\n"Two\nlines",');
  });

  it.each(["=HYPERLINK(1)", "@SUM(A1)", "+cmd|x", "-Ravi", "-1+A1", "\tx"])(
    "never lets %j run as a formula",
    (value) => {
      expect(toCsv([[value]])).toBe(`'${value}`);
    },
  );

  it.each(["+91 90000 00001", "-5", "+91-90000-00001"])(
    "leaves %s as it is",
    (value) => {
      expect(toCsv([[value]])).toBe(value);
    },
  );

  it("writes numbers, dates, lists and nothing", () => {
    const day = new Date("2026-12-26T06:00:00Z");
    expect(toCsv([[-3, true, day, ["a", "b"], undefined]])).toBe(
      '-3,true,2026-12-26T06:00:00.000Z,"[""a"",""b""]",',
    );
  });
});
