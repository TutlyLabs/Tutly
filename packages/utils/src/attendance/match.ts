import type { Join } from "./joins";
import { mergeJoins, minutesOf, withoutEmail } from "./joins";

/**
 * A line of a meeting report. Reports are read in the browser, and the email
 * address is only compared here: nothing this file returns contains one.
 */
export interface ReportLine {
  name: string;
  email?: string | null;
  minutes: number;
  from?: Date | null;
  to?: Date | null;
}

export interface CoursePerson {
  username: string;
  name: string;
  email: string | null;
  isStaff: boolean;
}

/** A typed name that staff have settled by hand. */
export interface SettledName {
  name: string;
  username: string;
}

export type PlacedBy = "STAFF" | "EMAIL" | "ROLL_NUMBER" | "SETTLED";

export interface PlacedPerson {
  username: string;
  by: PlacedBy;
  minutes: number;
  joins: Join[];
}

export interface Suggestion {
  username: string;
  because: "SAME_NAME" | "NAME_AND_DIGITS" | "NAME" | "SETTLED_BEFORE";
}

export interface OpenName {
  name: string;
  minutes: number;
  joins: Join[];
  /** For staff to confirm; never counted by itself. */
  suggestion: Suggestion | null;
}

export interface MatchedReport {
  placed: PlacedPerson[];
  open: OpenName[];
  /** Names of staff, who are left out. */
  staff: string[];
}

const lower = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const isDigit = (char: string | undefined) => /\d/.test(char ?? "");
const isLetter = (char: string | undefined) => /\p{L}/u.test(char ?? "");
const MIN_ROLL_LENGTH = 5;

/** Keeps only keys that stand for one person. */
function indexBy(
  people: readonly CoursePerson[],
  keyOf: (person: CoursePerson) => string,
) {
  const index = new Map<string, CoursePerson | null>();
  for (const person of people) {
    const key = keyOf(person);
    if (!key) continue;
    const known = index.get(key);
    index.set(
      key,
      known === undefined || known?.username === person.username
        ? person
        : null,
    );
  }
  return (key: string) => index.get(key) ?? null;
}

const compact = (value: string) => {
  const chars = [...value.toUpperCase()];
  const at = chars.flatMap((char, i) => (/[\p{L}\d]/u.test(char) ? [i] : []));
  return { chars, at, text: at.map((i) => chars[i]).join("") };
};

/**
 * Finds a roll number anywhere in a typed name, also with spaces or dashes in
 * it. It must stand on its own: 24DIT05012 is not in 24DIT050123.
 */
function rollNumberFinder(people: readonly CoursePerson[]) {
  const byRoll = indexBy(people, ({ username }) => compact(username).text);
  const lengths = [
    ...new Set(
      people
        .map(({ username }) => compact(username).text)
        .filter((roll) => roll.length >= MIN_ROLL_LENGTH && /\d/.test(roll))
        .map((roll) => roll.length),
    ),
  ].sort((a, b) => b - a);

  return (typed: string): CoursePerson | null => {
    const { chars, at, text } = compact(typed);
    const whole = byRoll(text);
    if (whole) return whole;
    const runsOn = (inside: number, outside: number) => {
      const [a, b] = [chars[inside], chars[outside]];
      return (isDigit(a) && isDigit(b)) || (isLetter(a) && isLetter(b));
    };
    for (const length of lengths) {
      const found = new Map<string, CoursePerson>();
      for (let i = 0; i + length <= text.length; i += 1) {
        const roll = text.slice(i, i + length);
        const person = /\d/.test(roll) ? byRoll(roll) : null;
        if (!person) continue;
        const [first, last] = [at[i]!, at[i + length - 1]!];
        if (runsOn(first, first - 1) || runsOn(last, last + 1)) continue;
        found.set(person.username, person);
      }
      if (found.size > 1) return null;
      if (found.size === 1) return [...found.values()][0]!;
    }
    return null;
  };
}

const words = (value: string) =>
  lower(value)
    .match(/\p{L}+/gu)
    ?.filter((word) => word.length >= 3) ?? [];

/** Phones and computers, with the words in their model names. */
const DEVICES =
  "android asus acer airpods browser chrome dell desktop device edge firefox galaxy google handset honor hot hp huawei infinix ipad iphone iqoo itel laptop lava lenovo lg lite mac macbook max mi micromax mini mobile moto motorola narzo neo nokia nord note nothing oneplus oppo pc phone pixel plus poco power prime pro realme redmi reno safari samsung sm smart sony spark tab tablet tecno tv ultra vivo web windows xiaomi xperia zoom";
const ANYONE =
  "admin anonymous attendee guest host me my name participant student test unknown user viewer";
const SHARED_NAMES = new Set(`${DEVICES} ${ANYONE}`.split(" "));

/** "Redmi Note 9" or "guest 2" can be anyone, so it is asked every time. */
export function isSharedName(name: string) {
  const parts = lower(name).match(/\p{L}+/gu) ?? [];
  return parts.every((part) => part.length < 2 || SHARED_NAMES.has(part));
}

function suggest(
  typed: string,
  students: readonly CoursePerson[],
): Suggestion | null {
  const same = students.filter(({ name }) => lower(name) === lower(typed));
  if (same.length === 1)
    return { username: same[0]!.username, because: "SAME_NAME" };
  if (same.length > 1) return null;

  const typedWords = words(typed);
  const digits = typed.match(/\d{3,}/g) ?? [];
  if (typedWords.length === 0) return null;
  const scored = students.flatMap(({ username, name }) => {
    const own = words(name);
    const hits = typedWords.filter((word) =>
      own.some((part) => part.startsWith(word) || word.startsWith(part)),
    ).length;
    const roll = compact(username).text;
    const hasDigits = digits.some((group) => roll.endsWith(group));
    if (hits === 0 || (!hasDigits && hits < typedWords.length)) return [];
    const because: Suggestion["because"] = hasDigits
      ? "NAME_AND_DIGITS"
      : "NAME";
    return [{ username, because, score: hits + (hasDigits ? 10 : 0) }];
  });
  const best = Math.max(...scored.map(({ score }) => score));
  const top = scored.filter(({ score }) => score === best);
  return top.length === 1
    ? { username: top[0]!.username, because: top[0]!.because }
    : null;
}

/**
 * Finds out who is behind each name of a report: by email address, then by a
 * roll number in the name, then by a name settled before. Everyone else stays
 * open, with a suggestion if there is a good one. What staff `chose` for this
 * very report comes before all of it.
 */
export function matchReport(
  lines: readonly ReportLine[],
  people: readonly CoursePerson[],
  settled: readonly SettledName[] = [],
  chosen: readonly SettledName[] = [],
): MatchedReport {
  const students = people.filter(({ isStaff }) => !isStaff);
  const byUsername = indexBy(people, ({ username }) => username);
  const byEmail = indexBy(people, ({ email }) => lower(email));
  const byRoll = rollNumberFinder(people);
  const staffNames = new Set(
    people.filter(({ isStaff }) => isStaff).map(({ name }) => lower(name)),
  );
  const studentNames = new Set(students.map(({ name }) => lower(name)));
  const settledAs = new Map<string, Set<string>>();
  for (const { name, username } of settled) {
    const key = lower(name);
    settledAs.set(key, (settledAs.get(key) ?? new Set()).add(username));
  }
  const settledFor = (name: string) => {
    const usernames = [...(settledAs.get(lower(name)) ?? [])];
    return usernames.length === 1 ? byUsername(usernames[0]!) : null;
  };

  const chosenAs = new Map(
    chosen.map(({ name, username }) => [lower(name), username]),
  );

  const placed = new Map<string, PlacedPerson>();
  const open = new Map<string, OpenName>();
  const staff = new Set<string>();
  for (const line of lines) {
    const name = withoutEmail(line.name);
    const known = settledFor(name);
    const attempts: [PlacedBy, CoursePerson | null][] = [
      ["STAFF", byUsername(chosenAs.get(lower(name)) ?? "")],
      ["EMAIL", byEmail(lower(line.email))],
      ["ROLL_NUMBER", byRoll(name)],
      ["SETTLED", isSharedName(name) ? null : known],
    ];
    const [by, person] = attempts.find(([, found]) => found) ?? [null, null];
    const isStaffName =
      staffNames.has(lower(name)) && !studentNames.has(lower(name));
    if (person ? person.isStaff : isStaffName) {
      staff.add(name);
      continue;
    }
    const join: Join = {
      name,
      minutes: line.minutes,
      from: line.from?.toISOString() ?? null,
      to: line.to?.toISOString() ?? null,
    };
    if (person && by) {
      const entry = placed.get(person.username);
      const joins = mergeJoins(entry?.joins ?? [], [join]);
      placed.set(person.username, {
        username: person.username,
        by: entry?.by ?? by,
        minutes: minutesOf(joins),
        joins,
      });
      continue;
    }
    const entry = open.get(lower(name));
    const joins = mergeJoins(entry?.joins ?? [], [join]);
    open.set(lower(name), {
      name: entry?.name ?? name,
      minutes: minutesOf(joins),
      joins,
      suggestion:
        entry?.suggestion ??
        (known
          ? { username: known.username, because: "SETTLED_BEFORE" }
          : suggest(name, students)),
    });
  }
  return {
    placed: [...placed.values()],
    open: [...open.values()].sort((a, b) => b.minutes - a.minutes),
    staff: [...staff],
  };
}
