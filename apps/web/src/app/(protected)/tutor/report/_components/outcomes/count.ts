import type { RouterOutputs } from "@/trpc/react";
import type { OutcomeReach } from "@tutly/utils/papers";
import { averageLevel, isCounted, outcomeReach } from "@tutly/utils/papers";

export type CourseOutcomes = RouterOutputs["outcomes"]["get"];
export type Question = CourseOutcomes["questions"][number];

export interface OutcomeRow extends OutcomeReach {
  number: number;
  text: string;
  questions: Question[];
  tests: string[];
}

export const testsOf = (questions: readonly Question[]) => [
  ...new Set(questions.map(({ test }) => test.title)),
];

export function countOutcomes({ outcomes, questions, rules }: CourseOutcomes) {
  const rows = outcomes.map((outcome): OutcomeRow => {
    const own = questions.filter((item) =>
      item.outcomes.includes(outcome.number),
    );
    return {
      ...outcome,
      ...outcomeReach(own, rules),
      questions: own,
      tests: testsOf(own),
    };
  });
  return { rows, average: averageLevel(rows.map(({ level }) => level)) };
}

/** The hardest first. What is not counted yet stands at the end. */
export const hardestFirst = (questions: readonly Question[]) =>
  [...questions].sort(
    (a, b) =>
      Number(isCounted(b)) - Number(isCounted(a)) ||
      (isCounted(a) ? a.reached / a.answered - b.reached / b.answered : 0),
  );

/** One question may stand in several tests. */
export const withoutOutcome = (questions: readonly Question[]) => [
  ...new Map(
    questions
      .filter(({ outcomes }) => outcomes.length === 0)
      .map((question) => [question.id, question]),
  ).values(),
];

/** At most two places: "2.25". */
export const levelWords = (level: number) => String(Number(level.toFixed(2)));

export const placeOf = ({ test, number, isPicked }: Question) =>
  `${test.title}, question ${number}${isPicked ? ", picked at random" : ""}`;
