import { describe, expect, it } from "vitest";

import { listAround, readPaste, videoUrl } from "./paste";
import { endOfCourse, lengthOf, lengthWords, secondWords } from "./words";

const [ONE, TWO] = ["7xQm2LkT9aE", "pR4vWc1uYhs"].map(videoUrl) as [
  string,
  string,
];

describe("what was pasted", () => {
  it("is a whole playlist", () => {
    expect(readPaste("https://youtube.com/playlist?list=PLk4rT9vQx2")).toEqual({
      playlist: "PLk4rT9vQx2",
      videos: [],
      others: [],
    });
  });

  it("is videos in their order, each one once", () => {
    const text = `https://youtu.be/pR4vWc1uYhs?t=30
      youtube.com/watch?v=7xQm2LkT9aE

      https://m.youtube.com/watch?v=pR4vWc1uYhs https://example.edu/a`;
    expect(readPaste(text)).toEqual({
      playlist: null,
      videos: [TWO, ONE],
      others: ["https://example.edu/a"],
    });
  });

  it("knows the playlist a video was opened from", () => {
    expect(listAround(`${ONE}&list=PLk4rT9vQx2&index=3`)).toBe("PLk4rT9vQx2");
    // A mix is made for one person, so others cannot open it.
    expect(listAround(`${ONE}&list=RD7xQm2LkT9aE`)).toBeNull();
    expect(listAround(ONE)).toBeNull();
  });

  it("is nothing yet", () => {
    expect(readPaste("  ")).toEqual({ playlist: null, videos: [], others: [] });
  });
});

describe("the words about it", () => {
  it.each([
    [23, 3, "2027-02-16"],
    [16, 3, "2027-01-31"],
    [4, 1, "2027-01-21"],
    [0, 3, "2026-12-24"],
  ])("%i classes at %i a week end on %s", (left, perWeek, day) => {
    expect(endOfCourse(left, perWeek, "2026-12-24")).toBe(day);
  });

  it("says lengths and places", () => {
    expect(lengthWords(20)).toBe("1 min");
    expect(lengthWords(31_620)).toBe("8 h 47 min");
    expect(secondWords(760)).toBe("12:40");
    expect(secondWords(3725)).toBe("1:02:05");
    expect(lengthOf([{ lengthSec: 60 }, { lengthSec: 90 }])).toBe(150);
    expect(lengthOf([{ lengthSec: 60 }, { lengthSec: null }])).toBeNull();
  });
});
