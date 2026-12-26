import { describe, expect, it } from "vitest";

import {
  chapterAt,
  chapterParts,
  chaptersAsText,
  isSeen,
  parseChapters,
  parseTime,
  tidyChapters,
} from "./chapters";

const read = (text: string) =>
  parseChapters(text).chapters.map(({ at, title }) => [at, title]);

describe("reading chapters", () => {
  it.each([
    ["0:00 Why the button feels slow", 0, "Why the button feels slow"],
    ["00:06:40 Writing to the cache", 400, "Writing to the cache"],
    ["1:02:03 - Your questions", 3723, "Your questions"],
    ["[17:20] Snapshot, then roll back", 1040, "Snapshot, then roll back"],
    ["(29:45): When two taps race", 1785, "When two taps race"],
    ["3. 12:30 | Closures", 750, "Closures"],
    ["▶️ 5:05 — 7:10 Array.map()", 305, "Array.map()"],
    ["• 102:30 A long class", 6150, "A long class"],
    ["2:15 ES6 modules: 3 ways", 135, "ES6 modules: 3 ways"],
  ])("%s", (line, at, title) => {
    expect(read(line)).toEqual([[at, title]]);
  });

  it("takes them out of a video description", () => {
    const text = `Class 52 of the course. Next class on Monday, 6:30 pm.

    Code: https://example.test/repo:80

    0:00 Intro
    06:40 The call stack

    29:45 Your questions
    6:30 pm Doubt session
    #javascript`;
    expect(read(text)).toEqual([
      [0, "Intro"],
      [400, "The call stack"],
      [1785, "Your questions"],
    ]);
    expect(parseChapters(text).without).toBe(4);
  });

  it("reads times at the end of the line, but not a lonely one", () => {
    expect(read("Intro 0:00\nThe call stack (6:40)")).toEqual([
      [0, "Intro"],
      [400, "The call stack"],
    ]);
    expect(read("We start at 6:30")).toEqual([]);
  });

  it("puts them in order, each second once, without empty ones", () => {
    expect(read("5:00 B\n0:00 A\n5:00 C\n7:00\n8:00 -")).toEqual([
      [0, "A"],
      [300, "B"],
    ]);
    expect(tidyChapters([{ at: 1.9, title: " a\n b " }])).toEqual([
      { at: 1, title: "a b" },
    ]);
    const many = Array.from({ length: 300 }, (_, at) => ({ at, title: "x" }));
    expect(tidyChapters(many)).toHaveLength(100);
  });

  it("stays quick with a very long line", () => {
    const start = performance.now();
    parseChapters(`${"0:0 -".repeat(20_000)}x`);
    parseChapters(`a${" ".repeat(100_000)}x`);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("reads back what it writes", () => {
    const chapters = [
      { at: 0, title: "Intro" },
      { at: 3723, title: "Questions" },
    ];
    expect(chaptersAsText(chapters)).toBe("0:00 Intro\n1:02:03 Questions");
    expect(parseChapters(chaptersAsText(chapters)).chapters).toEqual(chapters);
  });
});

describe("chapters in the player", () => {
  const chapters = [
    { at: 10, title: "A" },
    { at: 60, title: "B" },
  ];

  it("knows which one plays", () => {
    const names = [0, 10, 59, 60, 500].map(
      (second) => chapterAt(chapters, second)?.title,
    );
    expect(names).toEqual([undefined, "A", "A", "B", "B"]);
  });

  it("splits the bar", () => {
    expect(chapterParts(chapters, 100)).toEqual([
      { from: 0, until: 10, title: null },
      { from: 10, until: 60, title: "A" },
      { from: 60, until: 100, title: "B" },
    ]);
    expect(chapterParts(chapters, 50)).toHaveLength(2);
    expect(chapterParts([], 50)).toEqual([{ from: 0, until: 50, title: null }]);
    expect(chapterParts(chapters, 0)).toEqual([]);
  });

  it("ticks a chapter once nearly all of it was watched", () => {
    const part = { from: 100, until: 200 };
    expect(isSeen(part, [[0, 195]])).toBe(true);
    expect(
      isSeen(part, [
        [90, 150],
        [140, 192],
      ]),
    ).toBe(true);
    expect(
      isSeen(part, [
        [100, 150],
        [100, 150],
      ]),
    ).toBe(false);
    expect(isSeen(part, [])).toBe(false);
  });

  it("reads one time, and nothing around it", () => {
    expect(["23:10", " 1:02:03 ", "0:00", "75:30"].map(parseTime)).toEqual([
      1390, 3723, 0, 4530,
    ]);
    expect(["", "23", "23:1", "23:70", "6:00 pm"].map(parseTime)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});
