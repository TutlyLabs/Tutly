import { describe, expect, it } from "vitest";

import {
  certificateWaitsFor,
  formatNumber,
  initialsOf,
  parseNumber,
} from "./certificates";

describe("numbers", () => {
  it("are read the way people type them", () => {
    expect(formatNumber("7F3K92QD")).toBe("7F3K-92QD");
    for (const typed of ["7F3K-92QD", " 7f3k 92qd ", "7F3K92QD"])
      expect(parseNumber(typed)).toBe("7F3K92QD");
    expect(parseNumber("oil0-1234")).toBe("01101234");
  });

  it("are refused when they cannot be one", () => {
    for (const typed of ["", "7F3K", "7F3K-92QD-1", "7F3K-92Q!", "7F3K-92QU"])
      expect(parseNumber(typed)).toBeNull();
  });
});

describe("certificateWaitsFor", () => {
  const now = new Date("2026-12-26T00:00:00Z");
  const course = {
    courseId: "c",
    courseTitle: "Python",
    endDate: null,
    assignmentsSubmitted: 3,
    assignmentsMarked: 0,
    totalAssignments: 3,
    totalPoints: 0,
  };

  it("needs all assignments, and the end of a course that has one", () => {
    expect(certificateWaitsFor(course, now)).toBeNull();
    const missing = { ...course, assignmentsSubmitted: 2 };
    expect(certificateWaitsFor(missing, now)).toBe("ASSIGNMENTS");
    const empty = { ...course, assignmentsSubmitted: 0, totalAssignments: 0 };
    expect(certificateWaitsFor(empty, now)).toBe("ASSIGNMENTS");
    const running = { ...course, endDate: new Date("2027-01-10") };
    expect(certificateWaitsFor(running, now)).toBe("COURSE_END");
    const over = { ...course, endDate: new Date("2026-12-01") };
    expect(certificateWaitsFor(over, now)).toBeNull();
  });
});

it("names a person by initials", () => {
  expect(initialsOf("Ananya  Rao")).toBe("A. R.");
  expect(initialsOf("आशा")).toBe("आ.");
});
