import { expect, it } from "vitest";

import { USUAL_RULES } from "@tutly/utils/papers";

import type { CourseOutcomes } from "./count";
import {
  countOutcomes,
  hardestFirst,
  levelWords,
  withoutOutcome,
} from "./count";
import { sheetsOf } from "./save-outcomes";

const question = (
  id: string,
  outcome: number | number[] | null,
  reached: number,
  answered: number,
  title = "Mid-term 1",
) => ({
  id,
  text: `Question ${id}`,
  test: { id: title, title },
  number: 1,
  isPicked: false,
  outcomes: outcome === null ? [] : [outcome].flat(),
  reached,
  answered,
});

const course: CourseOutcomes = {
  rules: { answer: USUAL_RULES.answer, levels: [...USUAL_RULES.levels] },
  canChangeRules: false,
  outcomes: [
    { number: 1, text: "Take vital signs" },
    { number: 3, text: "Care for a wound" },
    { number: 4, text: "Talk with families" },
  ],
  questions: [
    question("a", 1, 50, 60),
    question("b", 3, 40, 60),
    question("c", 3, 30, 60, "Mid-term 2"),
    question("d", 3, 4, 4, "Mid-term 2"),
    question("e", null, 1, 60),
    question("e", null, 2, 60, "Mid-term 2"),
  ],
};

it("counts each outcome from its own questions", () => {
  const { rows, average } = countOutcomes(course);
  expect(rows).toMatchObject([
    { number: 1, percent: 83, level: 3, tests: ["Mid-term 1"] },
    {
      number: 3,
      percent: 58,
      counted: 2,
      level: 1,
      tests: ["Mid-term 1", "Mid-term 2"],
    },
    { number: 4, percent: null, level: null, tests: [] },
  ]);
  expect(average).toBe(2);
  // Named by the paper for two, so it counts for both.
  const both = { ...course, questions: [question("f", [1, 3], 45, 60)] };
  expect(countOutcomes(both).rows.map(({ percent }) => percent)).toEqual([
    75,
    75,
    null,
  ]);
  expect([2.25, 2, 5 / 3].map(levelWords)).toEqual(["2.25", "2", "1.67"]);
});

it("shows the hardest question first, and one without enough answers last", () => {
  const { rows } = countOutcomes(course);
  expect(hardestFirst(rows[1]!.questions).map(({ id }) => id)).toEqual([
    "c",
    "b",
    "d",
  ]);
});

it("asks only once about a question of two tests", () => {
  expect(withoutOutcome(course.questions).map(({ id }) => id)).toEqual(["e"]);
});

it("writes everything into the file that is needed to count it again", () => {
  const [outcomes, questions, how] = sheetsOf(course);
  expect(outcomes!.rows).toContainEqual([3, "Care for a wound", 3, 58, 1]);
  expect(outcomes!.rows).toContainEqual([
    4,
    "Talk with families",
    0,
    null,
    null,
  ]);
  expect(outcomes!.rows.at(-1)).toEqual([null, "Average level", null, null, 2]);
  expect(questions!.rows).toContainEqual([
    3,
    "Question d",
    "Mid-term 2",
    1,
    4,
    4,
    "No, fewer than 10 answers",
  ]);
  expect(how!.rows).toContainEqual(["Level 2 from, in % of the students", 60]);
});
