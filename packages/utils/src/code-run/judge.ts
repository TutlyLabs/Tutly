import type { Compare, Difference, SqlTable, TextPlace } from "./contract";

/**
 * Our main file prints this before the answer of the student's function. It only
 * separates the two for showing them. Printing it does not help anyone, because
 * the text after the last one is what gets compared.
 */
export const ANSWER_MARK = "\u001e";

export function splitAnswer(stdout: string): {
  answer: string;
  printed?: string;
} {
  const at = stdout.lastIndexOf(ANSWER_MARK);
  if (at < 0) return { answer: stdout };
  const printed = stdout.slice(0, at).split(ANSWER_MARK).join("");
  return {
    answer: stdout.slice(at + ANSWER_MARK.length),
    ...(printed && { printed }),
  };
}

interface Piece {
  text: string;
  place: TextPlace;
}

const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;

const WHOLE = /^[-+]?\d+$/;

/** Whole numbers have to be the same: a phone number is never nearly right. */
function isClose(a: string, b: string, tolerance: number) {
  if (WHOLE.test(a) && WHOLE.test(b)) return BigInt(a) === BigInt(b);
  const [x, y] = [Number(a), Number(b)];
  return x === y || Math.abs(x - y) <= tolerance * Math.max(1, Math.abs(y));
}

/** Where two texts start to differ, from 0, or -1. */
function firstDifference(
  answer: string,
  expected: string,
  tolerance?: number,
): number {
  if (answer === expected) return -1;
  if (tolerance !== undefined) return differenceOfNumbers();
  const length = Math.min(answer.length, expected.length);
  for (let i = 0; i < length; i++) if (answer[i] !== expected[i]) return i;
  return length;

  function differenceOfNumbers(): number {
    const a = [...answer.matchAll(NUMBER)];
    const b = [...expected.matchAll(NUMBER)];
    let endA = 0;
    let endB = 0;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const [x, y] = [a[i], b[i]];
      const textA = answer.slice(endA, x?.index);
      const textB = expected.slice(endB, y?.index);
      if (textA !== textB) return endA + firstDifference(textA, textB);
      if (!x || !y) return x?.index ?? answer.length;
      if (!isClose(x[0], y[0], tolerance!)) return x.index;
      endA = x.index + x[0].length;
      endB = y.index + y[0].length;
    }
    const at = firstDifference(answer.slice(endA), expected.slice(endB));
    return at < 0 ? -1 : endA + at;
  }
}

const lastOf = <T>(items: T[]): T | undefined => items[items.length - 1];

function piecesOf(text: string, by: Compare["by"]): Piece[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  if (by === "words") {
    return lines.flatMap((line, index) =>
      [...line.matchAll(/\S+/g)].map((word) => ({
        text: word[0],
        place: { line: index + 1, column: word.index + 1 },
      })),
    );
  }
  const pieces = lines.map((line, index) => ({
    text: by === "lines" ? line.trimEnd() : line,
    place: { line: index + 1, column: 1 },
  }));
  if (by === "lines") while (lastOf(pieces)?.text === "") pieces.pop();
  return pieces;
}

/** The end of the text, for something that is missing there. */
const placeAfter = (pieces: Piece[], by: Compare["by"]): TextPlace => {
  const last = lastOf(pieces);
  if (!last) return { line: 1, column: 1 };
  return by === "words"
    ? { line: last.place.line, column: last.place.column + last.text.length }
    : { line: last.place.line + 1, column: 1 };
};

/** `[3,1,2]` on one line: then its items are what may be in another order. */
function listItems(text: string): string[] | null {
  if (!text.trim().startsWith("[")) return null;
  try {
    const list: unknown = JSON.parse(text);
    return Array.isArray(list)
      ? list.map((item) => JSON.stringify(item))
      : null;
  } catch {
    return null;
  }
}

/** Trying every pair of more texts than this would take too long. */
const MAX_PAIRS = 1000;

/** Pairs every expected text with one answer, and says what is left over. */
function withoutPartner(answer: string[], expected: string[], tol?: number) {
  const open = new Map<string, number>();
  for (const text of expected) open.set(text, (open.get(text) ?? 0) + 1);
  const left = answer.flatMap((text, index) => {
    const count = open.get(text) ?? 0;
    if (count === 0) return [index];
    open.set(text, count - 1);
    return [];
  });
  const missing = [...open].flatMap(([text, count]) =>
    Array<string>(count).fill(text),
  );
  if (tol === undefined || left.length > MAX_PAIRS) return { left, missing };

  const stillLeft = left.filter((index) => {
    const at = missing.findIndex(
      (text) => firstDifference(answer[index]!, text, tol) < 0,
    );
    if (at >= 0) missing.splice(at, 1);
    return at < 0;
  });
  return { left: stillLeft, missing };
}

export interface Verdict {
  isRight: boolean;
  answer: string;
  printed?: string;
  difference?: Difference;
}

/** Compares what a program printed with what was expected. */
export function judge(
  stdout: string,
  expected: string,
  compare: Compare = { by: "lines" },
): Verdict {
  const { by, tolerance, anyOrder } = compare;
  const { answer, printed } = splitAnswer(stdout);
  const verdict = (difference?: Difference): Verdict => ({
    isRight: !difference,
    answer,
    ...(printed && { printed }),
    ...(difference && { difference }),
  });

  const got = piecesOf(answer, by);
  const wanted = piecesOf(expected, by);

  if (anyOrder) {
    const items = [listItems(answer), listItems(expected)] as const;
    const isList = items[0] !== null && items[1] !== null;
    const { left, missing } = withoutPartner(
      isList ? items[0]! : got.map(({ text }) => text),
      isList ? items[1]! : wanted.map(({ text }) => text),
      tolerance,
    );
    if (left.length === 0 && missing.length === 0) return verdict();
    const start = { line: 1, column: 1 };
    if (isList) return verdict({ answer: start, expected: start });
    return verdict({
      answer: got[left[0] ?? -1]?.place ?? placeAfter(got, by),
      expected:
        wanted.find(({ text }) => text === missing[0])?.place ??
        placeAfter(wanted, by),
    });
  }

  for (let i = 0; i < Math.max(got.length, wanted.length); i++) {
    const [a, b] = [got[i], wanted[i]];
    if (!a || !b) {
      return verdict({
        answer: a?.place ?? placeAfter(got, by),
        expected: b?.place ?? placeAfter(wanted, by),
      });
    }
    const at = firstDifference(a.text, b.text, tolerance);
    if (at >= 0) {
      const move = (place: TextPlace, text: string) => ({
        line: place.line,
        column: place.column + Math.min(at, text.length),
      });
      return verdict({
        answer: move(a.place, a.text),
        expected: move(b.place, b.text),
      });
    }
  }
  return verdict();
}

/**
 * Compares two tables by their values. Names of columns are free, because most
 * exercises do not ask for one.
 */
export function judgeTable(
  answer: SqlTable,
  expected: SqlTable,
  { tolerance, anyOrder }: Pick<Compare, "tolerance" | "anyOrder"> = {},
): boolean {
  if (answer.columns.length !== expected.columns.length) return false;
  if (answer.rows.length !== expected.rows.length) return false;
  // As the student sees them: 5 and "5" look the same in a table, NULL does not.
  const linesOf = ({ rows }: SqlTable) =>
    rows
      .map((row) =>
        row
          .map((value) => (value === null ? "-" : JSON.stringify(`${value}`)))
          .join(" "),
      )
      .join("\n");
  return judge(linesOf(answer), linesOf(expected), {
    by: "exact",
    tolerance: tolerance ?? 1e-9,
    anyOrder,
  }).isRight;
}
