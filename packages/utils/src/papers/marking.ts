import type { DrawnQuestion, Paper } from "./paper";
import type { Blank, QuestionContent } from "./questions";

/**
 * What a student gave, by place in the order they saw. Choices are places of
 * options, a match has one place of the right side for every entry on the left.
 */
export type Given = number[] | (number | null)[] | string[] | string;

/** `null` means that a person has to read it. */
export type Mark = number | null;

export function isEmpty(given: Given | null | undefined): boolean {
  if (given === null || given === undefined) return true;
  if (typeof given === "string") return !given.trim();
  return given.every(
    (entry) =>
      entry === null || (typeof entry === "string" && entry.trim() === ""),
  );
}

/** Whether an answer has the form its kind of question needs. */
export function fitsKind(kind: QuestionContent["kind"], given: Given): boolean {
  if (kind === "OUTPUT" || kind === "TEXT") return typeof given === "string";
  if (typeof given === "string") return false;
  if (kind === "BLANKS") return given.every((word) => typeof word === "string");
  const isPlace = (place: unknown) => Number.isInteger(place);
  if (kind === "MATCH")
    return given.every((place) => place === null || isPlace(place));
  return (
    given.every(isPlace) && (kind === "MULTIPLE_CHOICE" || given.length <= 1)
  );
}

const tidy = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .trim()
    .replace(/\s+/g, " ");

const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

/** Commas between digits are how people write large numbers. */
const asNumber = (text: string) => {
  const plain = text.replace(/(\d),(?=\d{2,3}(?:\D|$))/g, "$1");
  return NUMBER.test(plain) ? Number(plain) : null;
};

export function fitsBlank(given: string, blank: Blank): boolean {
  const word = tidy(given);
  if (!word) return false;
  const number = asNumber(word);
  return blank.accepted.some((accepted) => {
    const expected = tidy(accepted);
    if (!expected) return false;
    if (word === expected) return true;
    const right = asNumber(expected);
    if (number !== null && right !== null)
      return Math.abs(number - right) <= (blank.tolerance ?? 0) + 1e-9;
    return !blank.matchCase && word.toLowerCase() === expected.toLowerCase();
  });
}

/** Spaces at the end of a line and empty lines at the end do not count. */
const asOutput = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/^\n+|\n+$/g, "");

/** The share of a question that is right, from 0 to 1, or `null`. */
export function shareRight(
  question: QuestionContent,
  drawn: Pick<DrawnQuestion, "order" | "left">,
  given: Given,
  severalRight: Paper["severalRight"],
): number | null {
  switch (question.kind) {
    case "SINGLE_CHOICE":
    case "MULTIPLE_CHOICE": {
      const { right } = question.answer;
      const chosen = new Set(
        (given as number[]).map((place) => drawn.order?.[place]),
      );
      const hits = right.filter((id) => chosen.has(id)).length;
      const misses = chosen.size - hits;
      if (question.kind === "SINGLE_CHOICE") return hits > 0 ? 1 : 0;
      if (severalRight === "all")
        return hits === right.length && misses === 0 ? 1 : 0;
      return Math.max(0, (hits - misses) / right.length);
    }
    case "BLANKS": {
      const { blanks } = question.answer;
      const words = given as string[];
      const hits = blanks.filter((blank, place) =>
        fitsBlank(words[place] ?? "", blank),
      ).length;
      return hits / blanks.length;
    }
    case "MATCH": {
      const { pairs } = question.answer;
      const left = drawn.left ?? [];
      const places = given as (number | null)[];
      const hits = left.filter((id, index) => {
        const place = places[index];
        return typeof place === "number" && drawn.order?.[place] === pairs[id];
      }).length;
      return left.length === 0 ? 0 : hits / left.length;
    }
    case "OUTPUT": {
      const output = asOutput(given as string);
      return question.answer.accepted.some(
        (accepted) => asOutput(accepted) === output,
      )
        ? 1
        : 0;
    }
    case "TEXT":
      return null;
  }
}

const isChoice = (question: QuestionContent) =>
  question.kind === "SINGLE_CHOICE" || question.kind === "MULTIPLE_CHOICE";

/** Marks in hundredths. */
export function markAnswer(
  question: QuestionContent,
  drawn: DrawnQuestion,
  given: Given | null | undefined,
  severalRight: Paper["severalRight"] = "all",
): Mark {
  if (given === null || given === undefined || isEmpty(given)) return 0;
  if (!fitsKind(question.kind, given)) return 0;
  const share = shareRight(question, drawn, given, severalRight);
  if (share === null) return null;
  if (share === 0 && drawn.wrong && isChoice(question)) return -drawn.wrong;
  return Math.round(drawn.points * share);
}

/** Never below zero. `null` while a person still has to read something. */
export function totalOf(marks: readonly Mark[]): Mark {
  if (marks.some((mark) => mark === null)) return null;
  return Math.max(
    0,
    marks.reduce<number>((sum, mark) => sum + (mark ?? 0), 0),
  );
}

/** Whole marks, half rounded up, for the sums of other pages. */
export const roundedMark = (hundredths: number) =>
  Math.floor((hundredths + 50) / 100);

/** "Half a mark", "1 mark", "2.5 marks". */
export const marksInWords = (hundredths: number) =>
  hundredths === 50
    ? "Half a mark"
    : `${formatMark(hundredths)} ${hundredths === 100 ? "mark" : "marks"}`;

/** 750 as "7.5", 700 as "7". */
export const formatMark = (hundredths: number) =>
  String(Math.round(hundredths) / 100);
