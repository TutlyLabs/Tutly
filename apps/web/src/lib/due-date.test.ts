import { describe, expect, it } from "vitest";

import { indiaDay } from "./due-date";

describe("indiaDay", () => {
  it("changes at midnight in India", () => {
    expect(indiaDay("2026-12-30T18:29:59Z")).toBe("2026-12-30");
    expect(indiaDay("2026-12-30T18:30:00Z")).toBe("2026-12-31");
  });

  it("counts days from today, across months and years", () => {
    const evening = new Date("2026-12-28T16:00:00Z");
    expect(indiaDay(evening, 3)).toBe("2026-12-31");
    expect(indiaDay(evening, 7)).toBe("2027-01-04");
    expect(indiaDay(evening, 14)).toBe("2027-01-11");
  });

  it("shows the day of a due date saved before and after the fix", () => {
    expect(indiaDay("2026-12-30T00:00:00Z")).toBe("2026-12-30");
    expect(indiaDay("2026-12-30T18:29:59Z")).toBe("2026-12-30");
  });
});
