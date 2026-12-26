import { describe, expect, it } from "vitest";

import type { OutcomeAnswer } from ".";
import {
  areRules,
  averageLevel,
  numberOutcomes,
  outcomeNumbers,
  outcomeReach,
  outcomesFrom,
  questionReach,
  USUAL_RULES,
} from ".";

const answer = (points: number | null, more: Partial<OutcomeAnswer> = {}) => ({
  points,
  max: 100,
  isEmpty: false,
  ...more,
});
const reach = (reached: number, answered: number) => ({ reached, answered });

describe("a question", () => {
  it("is reached from the percent of its marks on", () => {
    const answers = [answer(60), answer(59), answer(250, { max: 400 })];
    expect(questionReach(answers, USUAL_RULES)).toEqual(reach(2, 3));
  });

  it("counts only who answered it, and only what is read", () => {
    const answers = [
      answer(100),
      answer(0),
      answer(0, { isEmpty: true }),
      answer(null),
      answer(0, { max: 0 }),
    ];
    expect(questionReach(answers, USUAL_RULES)).toEqual(reach(1, 2));
  });

  it("is exact on the border", () => {
    // 0.07 * 100 and 0.29 * 100 are not whole numbers in floating point.
    for (const percent of [7, 29, 57, 58]) {
      const rules = { ...USUAL_RULES, answer: percent };
      expect(questionReach([answer(percent)], rules).reached).toBe(1);
      expect(questionReach([answer(percent - 1)], rules).reached).toBe(0);
    }
  });
});

describe("an outcome", () => {
  it("is the average of its questions, each with the same weight", () => {
    const questions = [
      reach(27, 58),
      reach(38, 62),
      reach(41, 61),
      reach(43, 60),
      reach(44, 60),
      // Chosen by few, so it says nothing yet.
      reach(4, 4),
    ];
    expect(outcomeReach(questions, USUAL_RULES)).toEqual({
      counted: 5,
      percent: 64,
      level: 2,
    });
  });

  it("gets the level of the percent that is shown", () => {
    const levelAt = (reached: number, answered: number) =>
      outcomeReach([reach(reached, answered)], USUAL_RULES).level;
    expect([49, 50, 60, 70].map((n) => levelAt(n, 100))).toEqual([0, 1, 2, 3]);
    // 69.6 % is shown as 70 %.
    expect(levelAt(696, 1000)).toBe(3);
    expect(levelAt(694, 1000)).toBe(2);
  });

  it("has no number without a question that counts", () => {
    const nothing = { counted: 0, percent: null, level: null };
    expect(outcomeReach([], USUAL_RULES)).toEqual(nothing);
    expect(outcomeReach([reach(9, 9)], USUAL_RULES)).toEqual(nothing);
  });

  it("is left out of the average level without a level", () => {
    expect(averageLevel([3, 3, 2, 1, null])).toBe(2.25);
    expect(averageLevel([0, 1])).toBe(0.5);
    expect(averageLevel([null])).toBeNull();
  });
});

describe("the settings", () => {
  it("go up from level to level", () => {
    expect(areRules(USUAL_RULES)).toBe(true);
    expect(areRules({ answer: 40, levels: [50, 50, 60] })).toBe(false);
    expect(areRules({ answer: 0, levels: [50, 60, 70] })).toBe(false);
    expect(areRules({ answer: 60, levels: [50, 60, 101] })).toBe(false);
    expect(areRules({ answer: 60.5, levels: [50, 60, 70] })).toBe(false);
  });
});

describe("the words of a teacher", () => {
  it.each([
    ["CO2", [2]],
    ["2", [2]],
    ["co 3", [3]],
    ["CO-05", [5]],
    ["Outcome 5", [5]],
    ["Course outcome 5", [5]],
    ["CO1, CO3", [1, 3]],
    ["CO3 CO1", [1, 3]],
    ["1/3 and 5", [1, 3, 5]],
    ["CO1ANDCO3", [1, 3]],
    ["CO1CO3", [1, 3]],
    ["COURSEOUTCOME5", [5]],
    ["CO2, CO2", [2]],
  ])("finds every outcome in %j", (text, numbers) => {
    expect(outcomeNumbers(text, [1, 2, 3, 5])).toEqual(numbers);
  });

  it.each([
    "Unit 2 CO3",
    "UNIT2CO3",
    "CO1-CO3",
    "CO1-3",
    "CO1, CO9",
    "1.2",
    "CO",
    "wound care",
    "",
    null,
  ])("leaves %j for somebody to choose", (text) => {
    expect(outcomeNumbers(text, [1, 2, 3, 5])).toEqual([]);
  });

  it("reads a pasted list", () => {
    const pasted = [
      "CO1: Take vital signs",
      "2. Recognise   pain",
      "",
      "• Care for a wound",
      "CO-4 - Give medicine safely",
      "3 ways to talk with patients",
      "IV lines are kept clean",
    ];
    expect(outcomesFrom(pasted.join("\r\n"))).toEqual([
      "Take vital signs",
      "Recognise pain",
      "Care for a wound",
      "Give medicine safely",
      "3 ways to talk with patients",
      "IV lines are kept clean",
    ]);
  });
});

describe("the number of an outcome", () => {
  const numbersOf = (list: (number | undefined)[], isFree: boolean) =>
    numberOutcomes(
      list.map((number) => ({ number })),
      [1, 2, 3],
      isFree,
    ).map(({ number }) => number);

  it("stays, and a new one takes the next that was never used", () => {
    expect(numbersOf([1, 3, undefined, undefined], false)).toEqual([
      1, 3, 4, 5,
    ]);
    // Neither one that is unknown nor one that is used twice.
    expect(numbersOf([2, 2, 9], false)).toEqual([2, 4, 5]);
  });

  it("starts from 1 while no question belongs to any", () => {
    expect(numbersOf([3, undefined], true)).toEqual([1, 2]);
  });
});
