import { describe, expect, it } from "vitest";

import type { ContentOf, DrawnQuestion, Paper, QuestionContent } from ".";
import {
  countBlanks,
  describeEntry,
  drawPaper,
  EMPTY_PAPER,
  endFor,
  fingerprintOf,
  fitsBlank,
  formatMark,
  fullMarks,
  inRollOrder,
  isOver,
  markAnswer,
  marksInWords,
  paperProblems,
  questionCount,
  questionProblems,
  questionStats,
  readRecord,
  roundedMark,
  splitAtBlanks,
  stageOf,
  totalOf,
} from ".";

const options = (...texts: string[]) =>
  texts.map((text, index) => ({ id: `o${index}`, text }));

const choice = (
  texts: string[],
  right: number[],
  kind: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" = "SINGLE_CHOICE",
): ContentOf<"SINGLE_CHOICE"> =>
  ({
    kind,
    text: "Which one?",
    body: { options: options(...texts) },
    answer: { right: right.map((place) => `o${place}`) },
  }) as ContentOf<"SINGLE_CHOICE">;

const blanks = (
  text: string,
  ...accepted: string[][]
): ContentOf<"BLANKS"> => ({
  kind: "BLANKS",
  text,
  body: {},
  answer: { blanks: accepted.map((words) => ({ accepted: words })) },
});

const match: ContentOf<"MATCH"> = {
  kind: "MATCH",
  text: "Match the structure with its order",
  body: {
    left: [
      { id: "l1", text: "Stack" },
      { id: "l2", text: "Queue" },
    ],
    right: [
      { id: "r1", text: "Last in, first out" },
      { id: "r2", text: "First in, first out" },
      { id: "r3", text: "By priority" },
    ],
  },
  answer: { pairs: { l1: "r1", l2: "r2" } },
};

const drawn = (data: Partial<DrawnQuestion> = {}): DrawnQuestion => ({
  item: "i1",
  part: "p1",
  question: "q1",
  points: 100,
  ...data,
});

/** The same numbers every time. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const paperOf = (
  count: number,
  part: Partial<Paper["parts"][number]> = {},
) => ({
  ...EMPTY_PAPER,
  parts: [
    {
      id: "p1",
      items: Array.from({ length: count }, (_, index) => ({
        id: `i${index}`,
        question: `q${index}`,
        points: 50,
      })),
      ...part,
    },
  ],
});

const questionsOf = (count: number, question: QuestionContent) =>
  new Map(
    Array.from(
      { length: count },
      (_, index) => [`q${index}`, question] as const,
    ),
  );

describe("a question", () => {
  it("counts blanks, but not underscores in code", () => {
    const text = "A ___ is ____ fast.\n```python\nfor ___ in x:\n```\nEnd ___.";
    expect(countBlanks(text)).toBe(3);
    expect(splitAtBlanks(text)[2]).toContain("for ___ in x");
    expect(countBlanks("__init__ is a method")).toBe(0);
  });

  it.each<[string, QuestionContent, string]>([
    ["no right answer", choice(["a", "b"], []), "No right answer is given"],
    ["doubles", choice(["a", "a "], [0]), "Two options are the same"],
    ["one option", choice(["a"], [0]), "At least two options are needed"],
    [
      "too few answers",
      blanks("___ and ___", ["a"]),
      "The text has 2 blanks, but there is 1 answer",
    ],
    [
      "no blank",
      blanks("nothing", ["a"]),
      "There is no blank in the text. Write it as ___",
    ],
    [
      "no partner",
      { ...match, answer: { pairs: { l1: "r1" } } },
      "An entry on the left has no partner",
    ],
    [
      "no code",
      {
        kind: "OUTPUT",
        text: "What does it print?",
        body: {},
        answer: { accepted: ["1"] },
      },
      "The code is missing. Put it between lines of ```",
    ],
  ])("says what is wrong: %s", (_, question, problem) => {
    expect(questionProblems(question)).toEqual([problem]);
  });

  it("is fine", () => {
    expect(questionProblems(choice(["a", "b"], [1]))).toEqual([]);
    expect(questionProblems(match)).toEqual([]);
    expect(questionProblems(blanks("A ___", ["x"]))).toEqual([]);
  });

  it("is found again when only its order or spaces differ", () => {
    const one = fingerprintOf(choice(["Yes", "No"], [0]));
    expect(fingerprintOf(choice(["no ", "yes"], [1]))).toBe(one);
    expect(fingerprintOf(choice(["Yes", "Maybe"], [0]))).not.toBe(one);
  });
});

describe("marking", () => {
  const order = ["o2", "o0", "o1"];

  it("reads a choice by its place, not by its name", () => {
    const question = choice(["a", "b", "c"], [0]);
    expect(markAnswer(question, drawn({ order }), [1])).toBe(100);
    expect(markAnswer(question, drawn({ order }), [0])).toBe(0);
    expect(markAnswer(question, drawn({ order }), [7])).toBe(0);
  });

  it("takes each of several right answers when one is to be chosen", () => {
    const question = choice(["a", "b", "c"], [0, 1]);
    expect(questionProblems(question)).toEqual([]);
    const item = drawn({ order: ["o0", "o1", "o2"] });
    expect(markAnswer(question, item, [0])).toBe(100);
    expect(markAnswer(question, item, [1])).toBe(100);
    expect(markAnswer(question, item, [2])).toBe(0);
  });

  it("gives nothing for an answer in the wrong form", () => {
    const question = choice(["a", "b", "c"], [0]);
    expect(markAnswer(question, drawn({ order }), [1, 0])).toBe(0);
    expect(markAnswer(question, drawn({ order }), "a")).toBe(0);
    expect(markAnswer(match, drawn(), ["r1"])).toBe(0);
  });

  it("takes marks away for a wrong choice only", () => {
    const question = choice(["a", "b", "c"], [0]);
    const item = drawn({ order, wrong: 25 });
    expect(markAnswer(question, item, [0])).toBe(-25);
    expect(markAnswer(question, item, [])).toBe(0);
    expect(markAnswer(question, item, null)).toBe(0);
    const text = blanks("___", ["x"]);
    expect(markAnswer(text, drawn({ wrong: 25 }), ["y"])).toBe(0);
  });

  it("gives all or a share when several are right", () => {
    const question = choice(["a", "b", "c"], [0, 1], "MULTIPLE_CHOICE");
    const item = drawn({ order: ["o0", "o1", "o2"] });
    expect(markAnswer(question, item, [0, 1])).toBe(100);
    expect(markAnswer(question, item, [0])).toBe(0);
    expect(markAnswer(question, item, [0], "share")).toBe(50);
    expect(markAnswer(question, item, [0, 2], "share")).toBe(0);
    expect(markAnswer(question, item, [0, 1, 2], "all")).toBe(0);
  });

  it("gives marks for every blank", () => {
    const question = blanks("___ ___ ___", ["a"], ["b"], ["c"]);
    expect(markAnswer(question, drawn(), ["a", "x", "c"])).toBe(67);
    expect(markAnswer(question, drawn(), ["", " ", ""])).toBe(0);
  });

  it("gives marks for every pair", () => {
    const item = drawn({ left: ["l2", "l1"], order: ["r3", "r2", "r1"] });
    expect(markAnswer(match, item, [1, 2])).toBe(100);
    expect(markAnswer(match, item, [1, null])).toBe(50);
    expect(markAnswer(match, item, [0, 1])).toBe(0);
  });

  it("does not look at spaces at the end of an output", () => {
    const question: QuestionContent = {
      kind: "OUTPUT",
      text: "```c\n```",
      body: {},
      answer: { accepted: ["1\n 2"] },
    };
    expect(markAnswer(question, drawn(), "1  \r\n 2\n\n")).toBe(100);
    expect(markAnswer(question, drawn(), "1\n2")).toBe(0);
  });

  it("leaves a text to a person, but not an empty one", () => {
    const question: QuestionContent = {
      kind: "TEXT",
      text: "Why?",
      body: {},
      answer: {},
    };
    expect(markAnswer(question, drawn(), "Because")).toBeNull();
    expect(markAnswer(question, drawn(), "  ")).toBe(0);
    expect(totalOf([100, null])).toBeNull();
  });

  it("adds up in hundredths and rounds once", () => {
    expect(totalOf([50, 50, 25, -25])).toBe(100);
    expect(totalOf([-25, -25])).toBe(0);
    expect(formatMark(750)).toBe("7.5");
    expect(formatMark(700)).toBe("7");
    expect(roundedMark(750)).toBe(8);
    expect(roundedMark(749)).toBe(7);
  });

  it.each([
    ["polymorphism", "Polymorphism ", true],
    ["O(log n)", "o(LOG  N)", true],
    ["don't", "don’t", true],
    ["3.50", "3.5", true],
    ["1,00,000", "100000", true],
    ["-1", "\u22121", true],
    ["3.5", "3.6", false],
    ["12", "12a", false],
    ["", "", false],
  ])("reads a blank like a person: %s, %s", (accepted, given, fits) => {
    expect(fitsBlank(given, { accepted: [accepted] })).toBe(fits);
  });

  it("allows a tolerance, and capital letters when they count", () => {
    expect(fitsBlank("9.79", { accepted: ["9.8"], tolerance: 0.02 })).toBe(
      true,
    );
    expect(fitsBlank("9.7", { accepted: ["9.8"], tolerance: 0.02 })).toBe(
      false,
    );
    expect(fitsBlank("int", { accepted: ["Int"], matchCase: true })).toBe(
      false,
    );
  });
});

describe("drawing a paper", () => {
  const question = choice(["a", "b", "c", "All of the above"], [0]);

  it("picks and shuffles, and another student gets another one", () => {
    const paper = paperOf(20, { pick: 5 });
    const questions = questionsOf(20, question);
    const one = drawPaper(paper, questions, seeded(1));
    const two = drawPaper(paper, questions, seeded(2));
    expect(one).toHaveLength(5);
    expect(new Set(one.map(({ item }) => item)).size).toBe(5);
    expect(one).not.toEqual(two);
    expect(one).toEqual(drawPaper(paper, questions, seeded(1)));
    expect(questionCount(paper)).toBe(5);
    expect(fullMarks(paper)).toBe(250);
  });

  it("picks every question about equally often", () => {
    const paper = paperOf(10, { pick: 5 });
    const questions = questionsOf(10, question);
    const random = seeded(7);
    const seen = new Map<string, number>();
    for (let i = 0; i < 2000; i++)
      for (const { item } of drawPaper(paper, questions, random))
        seen.set(item, (seen.get(item) ?? 0) + 1);
    for (const count of seen.values()) {
      expect(count).toBeGreaterThan(850);
      expect(count).toBeLessThan(1150);
    }
  });

  it("keeps the order of the teacher when asked to", () => {
    const paper = {
      ...paperOf(8, { pick: 4 }),
      shuffleQuestions: false,
      shuffleOptions: false,
    };
    const items = drawPaper(paper, questionsOf(8, question), seeded(3));
    const places = items.map(({ item }) => Number(item.slice(1)));
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(items[0]?.order).toEqual(["o0", "o1", "o2", "o3"]);
  });

  it("keeps 'All of the above' at the end and 'Both A and B' as written", () => {
    for (let seed = 1; seed < 30; seed++) {
      const [first] = drawPaper(
        paperOf(1),
        questionsOf(1, question),
        seeded(seed),
      );
      expect(first?.order?.slice(-1)).toEqual(["o3"]);
      const [letters] = drawPaper(
        paperOf(1),
        questionsOf(1, choice(["a", "b", "Both A and B"], [2])),
        seeded(seed),
      );
      expect(letters?.order).toEqual(["o0", "o1", "o2"]);
    }
  });

  it("always mixes the right side of a match", () => {
    const paper = { ...paperOf(1), shuffleOptions: false };
    const orders = [1, 2, 3, 4, 5, 6].map((seed) =>
      drawPaper(paper, questionsOf(1, match), seeded(seed))[0]?.order?.join(),
    );
    expect(new Set(orders).size).toBeGreaterThan(1);
  });

  it("says what is wrong with a paper", () => {
    expect(paperProblems(EMPTY_PAPER)).toEqual([
      "The test has no questions yet",
    ]);
    expect(paperProblems(paperOf(3))).toEqual([]);
    expect(paperProblems(paperOf(3, { pick: 4, title: "Part A" }))).toEqual([
      "Part A: picks 4 questions, but has 3",
    ]);
    const uneven = paperOf(3, { pick: 2 });
    uneven.parts[0]!.items[0]!.points = 100;
    expect(paperProblems(uneven)).toEqual([
      "Part 1: questions that are picked at random need the same marks",
    ]);
  });
});

describe("the order of roll numbers", () => {
  it("goes on with letters after 99", () => {
    const rolls = ["23L31A05A0", "23l31a0502", "23L31A0599", "22L31A0501"];
    expect(inRollOrder(rolls, (roll) => roll)).toEqual([
      "22L31A0501",
      "23l31a0502",
      "23L31A0599",
      "23L31A05A0",
    ]);
  });

  it("counts when the length differs", () => {
    expect(inRollOrder(["10", "9", "101"], (roll) => roll)).toEqual([
      "9",
      "10",
      "101",
    ]);
  });
});

describe("how a question went", () => {
  /** The first students are the best of the class. */
  const outcomesOf = (chosen: string[], right: string) =>
    chosen.map((id, index) => ({
      points: id === right ? 100 : 0,
      max: 100,
      isEmpty: id === "",
      chosen: id ? [id] : [],
      overall: 1 - index / chosen.length,
    }));

  it("is hard when few get it, and the best do better", () => {
    const outcomes = outcomesOf([..."aaabbcbccbc"], "a");
    expect(questionStats(outcomes, ["a"])).toMatchObject({
      asked: 11,
      right: 3,
      chosen: { a: 3, b: 4, c: 4 },
      note: "HARD",
    });
  });

  it("asks to check the answer when the best chose another one", () => {
    const outcomes = outcomesOf([..."bbbbabaacac"], "a");
    expect(questionStats(outcomes, ["a"])).toMatchObject({
      note: "CHECK_ANSWER",
      preferred: "b",
    });
  });

  it("says nothing about a good question or a small class", () => {
    expect(questionStats(outcomesOf([..."aaaaaabbca"], "a"), ["a"]).note).toBe(
      null,
    );
    expect(questionStats(outcomesOf([..."bbb"], "a"), ["a"]).note).toBe(null);
    expect(questionStats([])).toMatchObject({ asked: 0, average: null });
  });
});

describe("the record", () => {
  it("says what happened, without judging", () => {
    const at = "2026-12-28T05:12:00Z";
    expect(describeEntry({ at, kind: "returned", seconds: 42 })).toBe(
      "Came back after 42 seconds",
    );
    expect(describeEntry({ at, kind: "paste", length: 212, question: 3 })).toBe(
      "Pasted 212 letters in question 3",
    );
    expect(
      describeEntry({ at, kind: "moreTime", minutes: 1, by: "Asha" }),
    ).toBe("1 more minute by Asha");
  });
});

describe("reading the record", () => {
  const at = (time: string) => `2026-12-28T05:${time}Z`;
  it("puts leaving and coming back into one line, where it began", () => {
    const lines = readRecord([
      { at: at("00:00"), kind: "started", device: "computer" },
      { at: at("10:00"), kind: "left" },
      { at: at("10:40"), kind: "returned", seconds: 40 },
      { at: at("20:00"), kind: "timeOver" },
      { at: at("24:00"), kind: "offline", seconds: 540 },
      { at: at("24:00"), kind: "lateAnswers", answers: 3 },
      { at: at("30:00"), kind: "left" },
    ]);
    expect(
      lines.map((line) => [line.at.toISOString().slice(14, 19), line.text]),
    ).toEqual([
      ["00:00", "Started on a computer"],
      ["10:00", "Left the window for 40 seconds"],
      ["15:00", "No internet for 9 minutes"],
      ["20:00", "Time over, handed in by itself"],
      ["24:00", "3 answers arrived after the end"],
      ["30:00", "Left the window"],
    ]);
  });

  it("says marks as people do", () => {
    expect([50, 100, 250, 600].map(marksInWords)).toEqual([
      "Half a mark",
      "1 mark",
      "2.5 marks",
      "6 marks",
    ]);
  });
});

describe("the clock", () => {
  const at = (time: string) => new Date(`2026-12-28T${time}:00+05:30`);
  const times = { opensAt: at("10:00"), closesAt: at("11:15"), minutes: 60 };

  it("gives everybody their own time, but not beyond the end", () => {
    expect(endFor(times, at("10:05"))).toEqual(at("11:05"));
    expect(endFor(times, at("11:00"))).toEqual(at("11:15"));
    expect(endFor({ ...times, minutes: null }, at("10:05"))).toEqual(
      at("11:15"),
    );
  });

  it("adds extra time in full, also after the end", () => {
    expect(endFor(times, at("10:05"), 15)).toEqual(at("11:20"));
    expect(endFor(times, at("10:30"), 15)).toEqual(at("11:30"));
  });

  it("waits a few seconds for the last answer", () => {
    const later = (seconds: number) =>
      new Date(at("11:05").getTime() + seconds * 1000);
    expect(isOver(at("11:05"), later(9))).toBe(false);
    expect(isOver(at("11:05"), later(11))).toBe(true);
  });

  it("knows where a student stands", () => {
    const writing = { endsAt: at("11:05"), isHandedIn: false };
    expect(stageOf(times, null, at("09:59"))).toBe("soon");
    expect(stageOf(times, null, at("10:00"))).toBe("open");
    expect(stageOf(times, null, at("11:15"))).toBe("missed");
    expect(stageOf(times, writing, at("11:00"))).toBe("writing");
    expect(stageOf(times, writing, at("11:06"))).toBe("handedIn");
    expect(stageOf(times, { ...writing, isHandedIn: true }, at("10:30"))).toBe(
      "handedIn",
    );
  });
});
