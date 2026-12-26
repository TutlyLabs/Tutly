import { expect, it } from "vitest";

import { sheetDate } from "./download";

it("writes a day so that a sheet can sort it", () => {
  expect(sheetDate(new Date(2026, 0, 5, 0, 5))).toBe("2026-01-05");
  expect(sheetDate(new Date(2026, 11, 26, 23, 55))).toBe("2026-12-26");
});
