import type { SqlValue } from "../code-run/contract";

/**
 * Functions that colleges teach and SQLite does not have. The browser and the
 * runner both add this list, so a query gives the same table in both.
 */
export interface SqlFunction {
  name: string;
  /** How many values it takes. -1: any number. */
  size: number;
  run: (...values: SqlValue[]) => SqlValue;
}

const DAY = 24 * 60 * 60 * 1000;
const DATE = /^(\d{4})-(\d\d?)-(\d\d?)(?:[ T](\d\d?):(\d\d)(?::(\d\d))?)?/;

const MONTHS =
  "January February March April May June July August September October November December".split(
    " ",
  );
const WEEKDAYS =
  "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");

function toDate(value: SqlValue | undefined): Date | null {
  const parts = DATE.exec(String(value ?? ""));
  if (!parts) return null;
  const [year, month, day, hour, minute, second] = parts
    .slice(1)
    .map((part) => Number(part ?? 0)) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return date.getUTCMonth() === month - 1 ? date : null;
}

const pad = (value: number) => String(value).padStart(2, "0");
const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const timeOf = (date: Date) => date.toISOString().slice(11, 19);
const dayOfYear = (date: Date) =>
  Math.floor((date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / DAY) +
  1;

const INDIA = 5.5 * 60 * 60 * 1000;
/** The clock on the wall of the student. */
const now = () => new Date(Date.now() + INDIA);

const FORMATS: Record<string, (date: Date) => string | number> = {
  Y: (date) => date.getUTCFullYear(),
  y: (date) => pad(date.getUTCFullYear() % 100),
  M: (date) => MONTHS[date.getUTCMonth()]!,
  b: (date) => MONTHS[date.getUTCMonth()]!.slice(0, 3),
  m: (date) => pad(date.getUTCMonth() + 1),
  c: (date) => date.getUTCMonth() + 1,
  d: (date) => pad(date.getUTCDate()),
  e: (date) => date.getUTCDate(),
  W: (date) => WEEKDAYS[date.getUTCDay()]!,
  a: (date) => WEEKDAYS[date.getUTCDay()]!.slice(0, 3),
  H: (date) => pad(date.getUTCHours()),
  h: (date) => pad(date.getUTCHours() % 12 || 12),
  i: (date) => pad(date.getUTCMinutes()),
  s: (date) => pad(date.getUTCSeconds()),
  p: (date) => (date.getUTCHours() < 12 ? "AM" : "PM"),
  T: timeOf,
  j: (date) => String(dayOfYear(date)).padStart(3, "0"),
};

const ofDate =
  (read: (date: Date) => SqlValue) =>
  (value: SqlValue): SqlValue => {
    const date = toDate(value);
    return date && read(date);
  };

/** One missing value makes the whole answer missing, as SQL does. */
const strict =
  (run: SqlFunction["run"]) =>
  (...values: SqlValue[]) =>
    values.includes(null) ? null : run(...values);

const text = String;
/** Letters, not bytes. */
const letters = (value: SqlValue) => [...text(value)];
const MAX_TEXT = 100_000;

function fill(value: SqlValue, size: SqlValue, by: SqlValue) {
  const [have, want] = [letters(value), Math.min(Number(size), MAX_TEXT)];
  if (want < 0) return null;
  if (have.length >= want)
    return { kept: have.slice(0, want).join(""), added: "" };
  const pattern = letters(by);
  if (pattern.length === 0) return null;
  const added = Array.from(
    { length: want - have.length },
    (_, index) => pattern[index % pattern.length],
  );
  return { kept: have.join(""), added: added.join("") };
}

const compare = (a: SqlValue, b: SqlValue) =>
  typeof a === "number" && typeof b === "number"
    ? a - b
    : text(a) < text(b)
      ? -1
      : text(a) > text(b)
        ? 1
        : 0;

const isTrue = (value: SqlValue | undefined) => {
  const number = parseFloat(text(value ?? 0));
  return !Number.isNaN(number) && number !== 0;
};

/** SQLite takes the number of values from the length of the function. */
const fn = (
  name: string,
  size: number,
  run: SqlFunction["run"],
): SqlFunction => ({
  name,
  size,
  run: Object.defineProperty(run, "length", { value: Math.max(size, 0) }),
});

export const SQL_FUNCTIONS: SqlFunction[] = [
  fn("NOW", 0, () => `${dayOf(now())} ${timeOf(now())}`),
  fn("SYSDATE", 0, () => `${dayOf(now())} ${timeOf(now())}`),
  fn("CURDATE", 0, () => dayOf(now())),
  fn("CURTIME", 0, () => timeOf(now())),
  fn(
    "YEAR",
    1,
    ofDate((date) => date.getUTCFullYear()),
  ),
  fn(
    "QUARTER",
    1,
    ofDate((date) => Math.floor(date.getUTCMonth() / 3) + 1),
  ),
  fn(
    "MONTH",
    1,
    ofDate((date) => date.getUTCMonth() + 1),
  ),
  fn(
    "MONTHNAME",
    1,
    ofDate((date) => MONTHS[date.getUTCMonth()]!),
  ),
  fn(
    "DAY",
    1,
    ofDate((date) => date.getUTCDate()),
  ),
  fn(
    "DAYOFMONTH",
    1,
    ofDate((date) => date.getUTCDate()),
  ),
  fn(
    "DAYOFWEEK",
    1,
    ofDate((date) => date.getUTCDay() + 1),
  ),
  fn(
    "WEEKDAY",
    1,
    ofDate((date) => (date.getUTCDay() + 6) % 7),
  ),
  fn(
    "DAYNAME",
    1,
    ofDate((date) => WEEKDAYS[date.getUTCDay()]!),
  ),
  fn("DAYOFYEAR", 1, ofDate(dayOfYear)),
  fn(
    "HOUR",
    1,
    ofDate((date) => date.getUTCHours()),
  ),
  fn(
    "MINUTE",
    1,
    ofDate((date) => date.getUTCMinutes()),
  ),
  fn(
    "SECOND",
    1,
    ofDate((date) => date.getUTCSeconds()),
  ),
  fn(
    "LAST_DAY",
    1,
    ofDate((date) =>
      dayOf(
        new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)),
      ),
    ),
  ),
  fn("DATEDIFF", 2, (from, to) => {
    const [a, b] = [toDate(from!), toDate(to!)];
    if (!a || !b) return null;
    return Math.floor(a.getTime() / DAY) - Math.floor(b.getTime() / DAY);
  }),
  fn("DATE_FORMAT", 2, (value, format) => {
    const date = toDate(value!);
    if (!date || format == null) return null;
    return text(format).replace(/%(.)/g, (_, key: string) =>
      text(FORMATS[key]?.(date) ?? key),
    );
  }),

  fn(
    "CONCAT",
    -1,
    strict((...parts) => parts.map(text).join("")),
  ),
  fn(
    "LEFT",
    2,
    strict((value, size) =>
      letters(value!)
        .slice(0, Math.max(0, Number(size)))
        .join(""),
    ),
  ),
  fn(
    "RIGHT",
    2,
    strict((value, size) =>
      Number(size) > 0 ? letters(value!).slice(-Number(size)).join("") : "",
    ),
  ),
  fn(
    "MID",
    3,
    strict((value, from, size) => {
      const all = letters(value!);
      const start =
        Number(from) < 0 ? all.length + Number(from) : Number(from) - 1;
      if (start < 0 || Number(size) < 1) return "";
      return all.slice(start, start + Number(size)).join("");
    }),
  ),
  fn(
    "LPAD",
    3,
    strict((value, size, by) => {
      const filled = fill(value!, size!, by!);
      return filled && filled.added + filled.kept;
    }),
  ),
  fn(
    "RPAD",
    3,
    strict((value, size, by) => {
      const filled = fill(value!, size!, by!);
      return filled && filled.kept + filled.added;
    }),
  ),
  fn(
    "REPEAT",
    2,
    strict((value, times) => {
      const size = text(value).length * Number(times);
      return size > MAX_TEXT
        ? null
        : text(value).repeat(Math.max(0, Math.floor(Number(times))));
    }),
  ),
  fn(
    "REVERSE",
    1,
    strict((value) => letters(value!).reverse().join("")),
  ),
  fn(
    "SPACE",
    1,
    strict((size) => " ".repeat(Math.min(Math.max(0, Number(size)), MAX_TEXT))),
  ),
  fn(
    "UCASE",
    1,
    strict((value) => text(value).toUpperCase()),
  ),
  fn(
    "LCASE",
    1,
    strict((value) => text(value).toLowerCase()),
  ),
  fn(
    "CHAR_LENGTH",
    1,
    strict((value) => letters(value!).length),
  ),
  fn(
    "LOCATE",
    2,
    strict(
      (part, value) =>
        text(value).toLowerCase().indexOf(text(part).toLowerCase()) + 1,
    ),
  ),
  fn(
    "SUBSTRING_INDEX",
    3,
    strict((value, by, count) => {
      if (text(by) === "" || Number(count) === 0) return "";
      const parts = text(value).split(text(by));
      return (
        Number(count) > 0
          ? parts.slice(0, Number(count))
          : parts.slice(Number(count))
      ).join(text(by));
    }),
  ),

  fn("IF", 3, (test, yes, no) => (isTrue(test) ? yes! : no!)),
  fn("NVL", 2, (value, instead) => value ?? instead ?? null),
  fn("NVL2", 3, (value, yes, no) => (value === null ? no! : yes!)),
  fn(
    "GREATEST",
    -1,
    strict((...values) =>
      values.reduce((best, value) => (compare(value, best) > 0 ? value : best)),
    ),
  ),
  fn(
    "LEAST",
    -1,
    strict((...values) =>
      values.reduce((best, value) => (compare(value, best) < 0 ? value : best)),
    ),
  ),
  fn(
    "TRUNCATE",
    2,
    strict((value, digits) => {
      const by = 10 ** Number(digits);
      return Math.trunc(Number((Number(value) * by).toPrecision(15))) / by;
    }),
  ),
];

export interface SqlStatement {
  text: string;
  /** Where it starts, from 1. */
  line: number;
}

/**
 * The statements of a script. The answer of a query is the table of the last
 * one that has any, so the browser and the runner have to split alike. A `;`
 * inside a text, a name, a comment or a trigger ends nothing.
 */
export function splitStatements(sql: string): SqlStatement[] {
  const TOKENS =
    /'(?:[^']|'')*'?|"(?:[^"]|"")*"?|`(?:[^`]|``)*`?|\[[^\]]*\]?|--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|;|[A-Za-z_]\w*|\s+|[\s\S]/g;
  const statements: SqlStatement[] = [];
  let from = -1;
  let words: string[] = [];
  let depth = 0;

  const close = (until: number) => {
    if (from >= 0)
      statements.push({
        text: sql.slice(from, until).trim(),
        line: sql.slice(0, from).split("\n").length,
      });
    from = -1;
    words = [];
    depth = 0;
  };

  for (const token of sql.matchAll(TOKENS)) {
    const [text] = token;
    if (/^(?:\s|--|\/\*)/.test(text)) continue;
    if (text === ";" && depth === 0) {
      close(token.index);
      continue;
    }
    if (from < 0) from = token.index;
    if (!/^[A-Za-z_]/.test(text)) continue;
    const word = text.toUpperCase();
    if (words.length < 4) words.push(word);
    // Only a trigger holds statements of its own.
    const isTrigger = words[0] === "CREATE" && words.includes("TRIGGER");
    if (isTrigger && (word === "BEGIN" || word === "CASE")) depth++;
    if (isTrigger && word === "END" && depth > 0) depth--;
  }
  close(sql.length);
  return statements;
}

/** Only the tables of a script, without what stands in them. */
export const withoutRows = (sql: string) =>
  splitStatements(sql)
    .map(({ text }) =>
      text.replace(
        /('(?:[^']|'')*'?|"(?:[^"]|"")*"?)|--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/g,
        (_, quoted: string | undefined) => quoted ?? " ",
      ),
    )
    .filter(
      (text) =>
        /^create\s+(?:temp(?:orary)?\s+)?table\b/i.test(text) &&
        !/\bas\s*\(?\s*(?:select|values|with)\b/i.test(text),
    )
    .map((text) => `${text};`)
    .join("\n");
