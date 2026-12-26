import { cellsOfText } from "@/app/(protected)/tutor/manage-users/_components/college/list/read-list";

export interface Student {
  username: string;
  name: string;
}

/** `null`: absent. */
export type Score = number | null;

export interface Fit {
  username: string;
  score: Score;
}

export type Doubt = { text: string; detail: string } & (
  | { kind: "stranger"; suggestion?: Student; score: Score }
  | { kind: "different"; username: string; score: Score }
  | { kind: "wrong" }
);

const ABSENT = /^(ab|abs|absent|a)$/i;

/** "24", "24.5", "24/30" or "Ab", and nothing else. */
export function readScore(cell: string): Score | undefined {
  const text = cell.trim();
  if (ABSENT.test(text)) return null;
  const [, number] = /^(\d+(?:[.,]\d+)?)(?:\s*\/\s*\d+)?$/.exec(text) ?? [];
  if (number === undefined) return undefined;
  return Math.round(Number(number.replace(",", ".")) * 100) / 100;
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .sort()
    .join(" ");
const tight = (text: string) =>
  text.replace(/[^\p{L}\p{N}]/gu, "").toUpperCase();

/** Whether two letters were swapped, or one is wrong, missing or too many. */
function isSlip(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4)
    return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return (
    x.slice(1) === y.slice(1) ||
    x.slice(1) === y ||
    x === y.slice(1) ||
    (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  );
}

/**
 * Two columns out of a sheet: who, by roll number or name, and the mark. What
 * is clear is a fit. A mark that is there already is never replaced by itself.
 */
export function matchPasted(
  text: string,
  students: readonly Student[],
  known: ReadonlyMap<string, Score>,
  outOf: number,
): { fits: Fit[]; doubts: Doubt[] } {
  const byNumber = new Map(students.map((one) => [tight(one.username), one]));
  const byName = new Map<string, Student | null>();
  for (const student of students) {
    const name = plain(student.name);
    // Two with the same name can only be told apart by their numbers.
    byName.set(name, byName.has(name) ? null : student);
  }
  const fits = new Map<string, Fit>();
  const doubts: Doubt[] = [];

  for (const [index, cells] of cellsOfText(text).entries()) {
    const filled = cells.filter(Boolean);
    const last = filled.at(-1);
    const who = filled.slice(0, -1);
    if (!last || who.length === 0) continue;
    const score = readScore(last);
    const found = who.flatMap(
      (cell) => byNumber.get(tight(cell)) ?? byName.get(plain(cell)) ?? [],
    )[0];
    if (score === undefined) {
      // The first line often names the columns.
      if (index === 0 && !found) continue;
      doubts.push({
        kind: "wrong",
        text: `${found?.name ?? who[0]!}: “${last}” is not a mark`,
        detail: "A number, or Ab for absent",
      });
      continue;
    }
    const twice = who.find((cell) => byName.get(plain(cell)) === null);
    if (!found && twice) {
      doubts.push({
        kind: "wrong",
        text: `More than one student is called ${twice}`,
        detail: "With the roll number it is clear",
      });
      continue;
    }
    if (!found) {
      const suggestion = students.find(
        ({ username }) =>
          !known.has(username) &&
          who.some((cell) => isSlip(tight(cell), tight(username))),
      );
      doubts.push({
        kind: "stranger",
        text: `${who[0]!} is not in this course`,
        detail: suggestion
          ? `Do you mean ${suggestion.username}, ${suggestion.name}?`
          : "It is left out",
        suggestion,
        score,
      });
      continue;
    }
    const { username, name } = found;
    if (score !== null && score > outOf) {
      doubts.push({
        kind: "wrong",
        text: `${name} has ${score}`,
        detail: `That is more than ${outOf}`,
      });
      continue;
    }
    const before = known.get(username);
    if (before === undefined) fits.set(username, { username, score });
    else if (before !== score) {
      doubts.push({
        kind: "different",
        username,
        score,
        text: `${name} ${before === null ? "is absent" : `has ${before}`} already`,
        detail: `The sheet says ${score ?? "Ab"}`,
      });
    }
  }
  return { fits: [...fits.values()], doubts };
}
