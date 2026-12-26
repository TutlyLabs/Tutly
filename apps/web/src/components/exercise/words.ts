import type {
  Language,
  RunOutcome,
  SqlTable,
  SqlValue,
} from "@tutly/utils/code-run";

const many = (count: number, one: string, more = `${one}s`) =>
  `${count} ${count === 1 ? one : more}`;

export function passWords(passed: number, total: number) {
  if (passed < total) return `${passed} of ${total} tests pass`;
  return total === 1 ? "The test passes" : `All ${total} tests pass`;
}

/** "0.03 s", because nobody counts in milliseconds. */
export const secondsWords = (ms: number) =>
  `${(Math.max(ms, 10) / 1000).toFixed(ms < 9995 ? 2 : 0)} s`;

/** "A colon is missing" after "Line 6:", but a name stays as it is. */
export const inSentence = (words: string) =>
  /^[A-Z][a-z]* [a-z]/.test(words)
    ? words.charAt(0).toLowerCase() + words.slice(1)
    : words;

export const limitWords = (ms: number) => many(ms / 1000, "second");

/**
 * Hand-ins, runs and tests of web projects wait in one line and take very
 * different times, so more than a few are told as a time.
 */
export function waitWords(ahead: number | null) {
  if (ahead === null) return "Waiting";
  if (ahead === 0) return "You are next";
  if (ahead <= 8) return `${ahead} before you`;
  const minutes = Math.ceil((ahead * 5) / 60);
  return minutes === 1 ? "About a minute" : `About ${minutes} minutes`;
}

/** In an empty editor, because most beginners get stuck at reading. */
export const HOW_TO_BEGIN: Record<Language, string> = {
  python: "input() reads a line, print() writes one",
  javascript:
    'require("fs").readFileSync(0, "utf8") reads everything, console.log() writes a line',
  c: 'scanf("%d", &n) reads a number, printf("%d\\n", n) writes one',
  cpp: "cin >> n reads a number, cout << n writes one",
  java: "new Scanner(System.in).nextInt() reads a number, System.out.println(n) writes one",
  go: "fmt.Scan(&n) reads a number, fmt.Println(n) writes one",
  sql: "The rows of your query are the answer",
};

/** How a test ended, after "Test 9". */
export const OUTCOMES: Record<RunOutcome, string> = {
  PASSED: "passes",
  WRONG_OUTPUT: "has another answer",
  TOO_SLOW: "is too slow",
  TOO_MUCH_MEMORY: "needs too much memory",
  TOO_MUCH_OUTPUT: "prints too much",
  CRASHED: "crashed",
  RAN: "ran",
  NOT_RUN: "did not run",
};

const plain = (text: string) => text.replace(/\s+/g, "");
const sorted = (lines: string[]) => [...lines].sort().join("\n");
const linesOf = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trimEnd())
    .filter(Boolean);

/** Nearly right is worth saying. `null` when it is not near. */
export function nearMiss(answer: string, expected: string): string | null {
  if (!answer.trim()) return "It printed nothing";
  if (plain(answer) === plain(expected))
    return "Right, except for the spaces and line breaks";
  if (plain(answer).toLowerCase() === plain(expected).toLowerCase())
    return "Right, except for capital letters";
  const [own, theirs] = [linesOf(answer), linesOf(expected)];
  if (theirs.length > 1 && sorted(own) === sorted(theirs))
    return "The right lines, in the wrong order";
  if (
    own.length > theirs.length &&
    own.slice(-theirs.length).join("\n") === theirs.join("\n")
  )
    return "The answer is right, but more is printed before it";
  return null;
}

const rowText = (row: SqlValue[]) =>
  JSON.stringify(row.map((value) => (value === null ? value : `${value}`)));

/** The cells of a row that differ. `null` when the whole row is another one. */
export function cellsThatDiffer(
  row: SqlValue[],
  other: SqlValue[] | undefined,
): Set<number> | null {
  if (row.length !== other?.length) return null;
  const cells = row.flatMap((value, index) =>
    rowText([value]) === rowText([other[index]!]) ? [] : [index],
  );
  return cells.length > 0 && cells.length < row.length ? new Set(cells) : null;
}

/** What is different about a table, and which of its rows. */
export function tableDifference(answer: SqlTable, expected: SqlTable) {
  const [own, theirs] = [answer.rows.map(rowText), expected.rows.map(rowText)];
  const differs = (a: string[], b: string[]) =>
    new Set(a.flatMap((row, index) => (row === b[index] ? [] : [index])));
  const marked = {
    answer: differs(own, theirs),
    expected: differs(theirs, own),
  };
  const words = () => {
    if (answer.columns.length === 0) return "The query gives no table";
    if (answer.columns.length !== expected.columns.length)
      return `It should have ${many(expected.columns.length, "column")}, it has ${answer.columns.length}`;
    if (own.length !== theirs.length)
      return `It should have ${many(theirs.length, "row")}, it has ${own.length}`;
    if (sorted(own) === sorted(theirs))
      return "The right rows, in the wrong order";
    return marked.answer.size === 1
      ? "One row is different"
      : `${marked.answer.size} rows are different`;
  };
  return { words: words(), marked };
}
