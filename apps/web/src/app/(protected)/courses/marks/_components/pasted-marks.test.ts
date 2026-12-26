import { expect, it } from "vitest";

import { matchPasted, readScore } from "./pasted-marks";

const students = [
  { username: "26BSN001", name: "Ananya Rao" },
  { username: "26BSN002", name: "Kabir Khan" },
  { username: "26BSN006", name: "Vikram Shetty" },
  { username: "26BSN009", name: "Nikhil P" },
  { username: "26BSN010", name: "Nikhil P" },
];
const match = (text: string, known: [string, number | null][] = []) =>
  matchPasted(text, students, new Map(known), 30);
const doubts = (text: string, known?: [string, number | null][]) =>
  match(text, known).doubts.map(({ text: words, detail }) => [words, detail]);

it("reads a mark in the ways people write it", () => {
  expect(
    ["24", "24.5", "24,5", " 24/30 ", "ab", "Absent"].map(readScore),
  ).toEqual([24, 24.5, 24.5, 24, null, null]);
  expect(["", "-", "24 a", "x"].map(readScore)).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});

it("finds students by roll number or by name, below the names of the columns", () => {
  expect(
    match("Reg. No.\tMid-term 1\n26bsn-001\t27\nKhan, Kabir\tab").fits,
  ).toEqual([
    { username: "26BSN001", score: 27 },
    { username: "26BSN002", score: null },
  ]);
  expect(match("26BSN001\tAnanya Rao\t27").fits).toHaveLength(1);
});

it("asks about a number that is not in the course, and offers the likely one", () => {
  expect(doubts("26BNS006\t19\n26BSN001\t20\nX\t3")).toEqual([
    ["26BNS006 is not in this course", "Do you mean 26BSN006, Vikram Shetty?"],
    ["X is not in this course", "It is left out"],
  ]);
});

it("does not guess between two people with the same name", () => {
  expect(doubts("Nikhil P\t12\n26BSN001\t1")).toEqual([
    [
      "More than one student is called Nikhil P",
      "With the roll number it is clear",
    ],
  ]);
});

it("never replaces a mark by itself, and says nothing about the same one", () => {
  const known: [string, number | null][] = [
    ["26BSN001", 27],
    ["26BSN002", 15],
  ];
  expect(match("26BSN001\t27\n26BSN002\t18", known)).toEqual({
    fits: [],
    doubts: [
      {
        kind: "different",
        username: "26BSN002",
        score: 18,
        text: "Kabir Khan has 15 already",
        detail: "The sheet says 18",
      },
    ],
  });
});

it("refuses what cannot be a mark", () => {
  expect(doubts("26BSN001\t34\n26BSN002\tgood")).toEqual([
    ["Ananya Rao has 34", "That is more than 30"],
    ["Kabir Khan: “good” is not a mark", "A number, or Ab for absent"],
  ]);
});
