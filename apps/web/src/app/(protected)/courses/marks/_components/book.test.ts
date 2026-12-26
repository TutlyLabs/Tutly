import { describe, expect, it } from "vitest";

import type { Book, BookStudent } from "./book";
import { averageOf, lacksIn, shownColumns, shownText, withMarks } from "./book";

const student = (
  username: string,
  score?: number | null,
): BookStudent => ({
  person: { id: username, name: username, username, image: null },
  marks: score === undefined ? {} : { mid: { score } },
  work: { average: null, waiting: 0 },
  attendance: null,
});

const book: Book = {
  canType: true,
  columns: [
    { id: "mid", name: "Mid-term 1", outOf: 30, date: null, isOpen: false },
  ],
  hasWork: true,
  hasAttendance: false,
  students: [student("A1", 24), student("A2", null), student("A3")],
};

describe("the marks book on the screen", () => {
  it("leaves out who was absent when it takes the average", () => {
    expect(averageOf([24, null, 21, undefined])).toBe(22.5);
    expect(averageOf([null, undefined])).toBeNull();
    expect(averageOf([10, 9, 9])).toBe(9.3);
  });

  it("counts absent as a mark, and nothing as no mark", () => {
    const names = lacksIn(book, "mid").map(({ person }) => person.username);
    expect(names).toEqual(["A3"]);
  });

  it("shows a number, Ab, or a dash", () => {
    const [column, work] = shownColumns(book, "course");
    expect(book.students.map((one) => shownText(column!, one))).toEqual([
      "24",
      "Ab",
      "–",
    ]);
    expect(work).toMatchObject({ name: "Assignments", detail: "of 10" });
  });

  it("writes marks over, and takes one away", () => {
    const next = withMarks(book, "mid", [
      { username: "A1", score: undefined },
      { username: "A3", score: 0 },
    ]);
    expect(next.students.map(({ marks }) => marks.mid?.score)).toEqual([
      undefined,
      null,
      0,
    ]);
    // Everybody else stays the same object, so their rows are not drawn again.
    expect(next.students[1]).toBe(book.students[1]);
  });
});
