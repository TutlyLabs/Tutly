import type { Mark } from "./marking";

/** In whole percent. Each college justifies its own numbers. */
export interface OutcomeRules {
  /** An answer with so much of its marks has reached the outcome. */
  answer: number;
  /** So many of the students, and the outcome is at level 1, 2 or 3. */
  levels: readonly [number, number, number];
}

export const USUAL_RULES: OutcomeRules = { answer: 60, levels: [50, 60, 70] };

/** With fewer answers a share says more about chance than the outcome. */
export const ENOUGH_ANSWERS = 10;
export const OUTCOME_LIMITS = { count: 30, words: 300 } as const;

export const areRules = ({ answer, levels: [one, two, three] }: OutcomeRules) =>
  [answer, one, two, three].every(
    (percent) => Number.isInteger(percent) && percent >= 1 && percent <= 100,
  ) &&
  one < two &&
  two < three;

/** One answer to a question. */
export interface OutcomeAnswer {
  points: Mark;
  max: number;
  isEmpty: boolean;
}

export interface QuestionReach {
  /** Without empty answers, and those nobody has read yet. */
  answered: number;
  reached: number;
}

export function questionReach(
  answers: readonly OutcomeAnswer[],
  rules: OutcomeRules,
): QuestionReach {
  const read = answers.filter(
    ({ points, max, isEmpty }) => points !== null && max > 0 && !isEmpty,
  );
  return {
    answered: read.length,
    reached: read.filter(
      ({ points, max }) => (points ?? 0) * 100 >= max * rules.answer,
    ).length,
  };
}

export const isCounted = ({ answered }: QuestionReach) =>
  answered >= ENOUGH_ANSWERS;

export type Level = 0 | 1 | 2 | 3;

export interface OutcomeReach {
  /** Questions with enough answers. */
  counted: number;
  /** Their average share of students, in whole percent. */
  percent: number | null;
  level: Level | null;
}

/**
 * The average of its questions. The level comes from the percent as it is
 * shown, so that whoever reads the page gets the same one.
 */
export function outcomeReach(
  questions: readonly QuestionReach[],
  { levels }: OutcomeRules,
): OutcomeReach {
  const counted = questions.filter(isCounted);
  if (counted.length === 0) return { counted: 0, percent: null, level: null };
  const sum = counted.reduce(
    (total, { reached, answered }) => total + reached / answered,
    0,
  );
  const percent = Math.round((sum / counted.length) * 100);
  return {
    counted: counted.length,
    percent,
    level: levels.filter((from) => percent >= from).length as Level,
  };
}

/** Outcomes without a level are not part of it. */
export function averageLevel(levels: readonly (Level | null)[]) {
  const known = levels.flatMap((level) => level ?? []);
  return known.length === 0
    ? null
    : known.reduce<number>((sum, level) => sum + level, 0) / known.length;
}

const ONE_OUTCOME =
  /^(?:(?:course\s*)?outcome|clo|co|lo)?[\s.:-]*0*(\d{1,3})$/i;
/** An import takes the spaces out: "CO1ANDCO3". */
const BETWEEN =
  /\s*[,;/&+]\s*|(?<=\d)\s*and\s*|(?<=\d)\s*(?=(?:clo|co|lo)[\s.:-]*\d)/i;

/**
 * Which outcomes a question names: "CO2", "2", "Outcome 5" or "CO1, CO3". When
 * any part of it is not clear, such as "Unit 2 CO3", it names none: somebody
 * has to choose, so that it never counts quietly for the wrong one.
 */
export function outcomeNumbers(
  text: string | null | undefined,
  known: readonly number[],
): number[] {
  const parts = (text ?? "").trim().split(BETWEEN);
  const numbers = parts.map((part) => Number(ONE_OUTCOME.exec(part)?.[1]));
  return numbers.every((number) => known.includes(number))
    ? [...new Set(numbers)].sort((a, b) => a - b)
    : [];
}

/** A pasted list, one per line, with or without numbers in front. */
export const outcomesFrom = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*[-*•–]\s*/, "")
        .replace(/^\s*(?:[a-z]{1,3}\s*-?\s*)?\d{1,2}\s*[.:)\t–-]\s*/i, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);

/**
 * A number stays with its outcome, as it is printed on papers, and a new one
 * takes the next. Only while no question belongs to any (`isFree`) are they
 * counted from 1 again.
 */
export function numberOutcomes<T extends { number?: number }>(
  outcomes: readonly T[],
  known: readonly number[],
  isFree: boolean,
): (T & { number: number })[] {
  const taken = new Set<number>();
  let last = Math.max(0, ...known);
  return outcomes.map((outcome, index) => {
    if (isFree) return { ...outcome, number: index + 1 };
    const { number } = outcome;
    const isOwn =
      number !== undefined && known.includes(number) && !taken.has(number);
    const own = isOwn ? number : ++last;
    taken.add(own);
    return { ...outcome, number: own };
  });
}
