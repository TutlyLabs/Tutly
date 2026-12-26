import type { DayKey } from "../engagement";
import type { Repeat } from "./repeat";
import {
  addDays,
  dayInMonth,
  dayKeyOf,
  isDayKey,
  startOfDay,
  weekdayOf,
} from "../engagement";
import { firstDay, nextDay } from "./repeat";
import {
  COUNT,
  countOf,
  DAILY_WORDS,
  DAY_WORDS,
  MONTH,
  monthNumber,
  WEEKDAY,
  weekdayNumber,
} from "./words";

export interface FoundWords {
  kind: "day" | "time" | "repeat" | "length";
  text: string;
  start: number;
  end: number;
}

export interface ReadLine {
  /** What is left without the words that were understood. */
  title: string;
  day: DayKey | null;
  /** India time, "17:00". */
  time: string | null;
  /** The last moment, "2026-12-28T10:00", or only the day. */
  due: string | null;
  repeat: Repeat | null;
  /** How long it is meant to take. */
  minutes: number | null;
  /** In the order of the text, to mark them while typing. */
  found: FoundWords[];
}

interface Context {
  today: DayKey;
  /** A time was read, and today it is still to come. */
  isAhead: boolean;
  /** What stands before and after the words, other findings left out. */
  before: string;
  after: string;
}

type Groups = Record<string, string | undefined>;

interface Rule<T> {
  pattern: RegExp;
  /** Null when the words mean something else here. */
  read: (groups: Groups, context: Context) => T | null;
}

const rule = <T>(source: string, read: Rule<T>["read"]): Rule<T> => ({
  pattern: new RegExp(
    `(?<![\\p{L}\\p{M}\\p{N}])(?:${source})(?![\\p{L}\\p{M}\\p{N}])`,
    "giu",
  ),
  read,
});

/** "By monday" is when it has to be done, "monday" is when I do it. */
const DEADLINE = /^(?:by|due|before|until|till?)\s/i;

/** Stands where other words were understood. Never typed. */
const TAKEN = "\uE000";

const isEnd = (text: string) => /^[\s\uE000.,;:!)\]-]*$/.test(text);
const pad = (value: number) => String(value).padStart(2, "0");
const monthOf = (day: DayKey): [year: number, month: number] => [
  Number(day.slice(0, 4)),
  Number(day.slice(5, 7)),
];

const LEAD =
  "(?:(?<lead>on|by|due(?:\\s+(?:by|on))?|before|until|till?|from|this|coming)\\s+)?";

// ─── Time ───────────────────────────────────────────────────────────────────

const HOUR = "(?<hour>\\d{1,2})(?:[:.](?<minute>[0-5]\\d))?";
const HALF = "(?<half>am|pm|a\\.m\\.?|p\\.m\\.?)";

const isPm = (half: string) => half.toLowerCase().startsWith("p");

function clock(hour: number, minute: number, half?: string): string | null {
  if (minute > 59) return null;
  if (half === undefined) {
    return hour > 23 ? null : `${pad(hour)}:${pad(minute)}`;
  }
  if (hour < 1 || hour > 12) return null;
  return `${pad((hour % 12) + (isPm(half) ? 12 : 0))}:${pad(minute)}`;
}

const minutesOf = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** Without "am" or "pm": lessons and work are rarely at 5 in the morning. */
function guessClock(hour: number, minute: number): string | null {
  if (hour < 1 || hour > 23) return null;
  return clock(hour < 8 ? hour + 12 : hour, minute);
}

interface Time {
  time: string;
  /** "am" or "pm" was not said. */
  isGuess?: boolean;
  minutes?: number;
}

const at = (time: string | null, more: Partial<Time> = {}): Time | null =>
  time ? { time, ...more } : null;

const TIMES: Rule<Time>[] = [
  rule(
    `(?:(?:at|from)\\s+)?${HOUR}\\s*(?<startHalf>am|pm)?\\s*(?:-|–|to)\\s*` +
      `(?<endHour>\\d{1,2})(?:[:.](?<endMinute>[0-5]\\d))?\\s*${HALF}`,
    (g) => {
      const end = clock(Number(g.endHour), Number(g.endMinute ?? 0), g.half);
      if (!end) return null;
      const startIn = (half?: string) =>
        clock(Number(g.hour), Number(g.minute ?? 0), half);
      const start = g.startHalf
        ? startIn(g.startHalf)
        : [startIn(g.half), startIn("am")].find((time) => time && time < end);
      if (!start) return null;
      const minutes = minutesOf(end) - minutesOf(start);
      return at(start, minutes > 0 ? { minutes } : {});
    },
  ),
  rule(`(?:(?:at|by|due|before|@)\\s*)?${HOUR}\\s*${HALF}`, (g) =>
    at(clock(Number(g.hour), Number(g.minute ?? 0), g.half)),
  ),
  rule(
    "(?:(?:at|by|due|before|@)\\s*)?(?<hour>\\d{1,2}):(?<minute>[0-5]\\d)",
    (g) => {
      const [hour, minute] = [Number(g.hour), Number(g.minute)];
      return g.hour?.startsWith("0") || hour > 12
        ? at(clock(hour, minute))
        : at(guessClock(hour, minute), { isGuess: true });
    },
  ),
  rule(
    `(?:at\\s+)?${HOUR}\\s*(?:o'?\\s?clock|baje|bje|gantalaku|बजे|వద్ద)`,
    (g) =>
      at(guessClock(Number(g.hour), Number(g.minute ?? 0)), { isGuess: true }),
  ),
  rule("(?:(?:at|by|due|before)\\s+)?(?<name>noon|midnight)", (g) =>
    at(g.name?.toLowerCase() === "noon" ? "12:00" : "23:59"),
  ),
  rule("tonight", () => at("20:00")),
];

const PARTS: Record<string, string> = {
  morning: "09:00",
  afternoon: "14:00",
  evening: "18:00",
  night: "20:00",
};

/** Read last, because only a known day makes these words a time. */
const LATE_TIMES: Rule<Time>[] = [
  rule(
    "(?:in\\s+the\\s+|this\\s+)?(?<part>morning|afternoon|evening|night)",
    (g, { before }) =>
      before.trimEnd().endsWith(TAKEN)
        ? at(PARTS[g.part?.toLowerCase() ?? ""] ?? null)
        : null,
  ),
  rule(`(?:at|@|by)\\s*${HOUR}`, (g, { after }) => {
    const isWhole =
      isEnd(after) ||
      /^\s*(?:[\uE000,;]|(?:on|in|with|near|for)\s)/i.test(after);
    return isWhole
      ? at(guessClock(Number(g.hour), Number(g.minute ?? 0)), { isGuess: true })
      : null;
  }),
];

// ─── Day ────────────────────────────────────────────────────────────────────

/** The next time a day and month come round, today included. */
function comingDate(
  today: DayKey,
  day: number,
  month: number,
  year?: string,
): DayKey | null {
  const [thisYear] = monthOf(today);
  const inYear = (value: number): DayKey | null => {
    const key = `${value}-${pad(month)}-${pad(day)}`;
    return isDayKey(key) ? key : null;
  };
  if (year) return inYear(Number(year.length === 2 ? `20${year}` : year));
  for (let value = thisYear; value <= thisYear + 8; value++) {
    const key = inYear(value);
    if (key && key >= today) return key;
  }
  return null;
}

/** On a Friday, "friday" is the one in a week, unless its time is still to come. */
function comingWeekday(
  weekday: number,
  today: DayKey,
  which?: "this" | "next",
): DayKey {
  const ahead = (weekday - weekdayOf(today) + 7) % 7;
  if (which === "this") return addDays(today, ahead);
  if (which === "next")
    return addDays(today, 8 - weekdayOf(today) + weekday - 1);
  return addDays(today, ahead || 7);
}

const inMonths = (today: DayKey, count: number) => {
  const [year, month] = monthOf(today);
  const months = year * 12 + month - 1 + count;
  const day = Number(today.slice(8));
  return dayInMonth(Math.floor(months / 12), (months % 12) + 1, day);
};

const YEAR = "(?<year>20\\d\\d)";
const DATE = "(?<date>\\d{1,2})(?:st|nd|rd|th)?";

const DAYS: Rule<DayKey>[] = [
  ...DAY_WORDS.map(([ahead, words]) =>
    rule(`${LEAD}(?:${words})`, (_, { today }) => addDays(today, ahead)),
  ),
  rule(
    `${LEAD}(?:the\\s+)?${DATE}\\s*(?:of\\s+)?(?<month>${MONTH})(?:,?\\s+${YEAR})?`,
    (g, { today }) =>
      comingDate(today, Number(g.date), monthNumber(g.month ?? ""), g.year),
  ),
  rule(
    `${LEAD}(?<month>${MONTH})\\s+${DATE}(?:,?\\s+${YEAR})?`,
    (g, { today }) =>
      comingDate(today, Number(g.date), monthNumber(g.month ?? ""), g.year),
  ),
  rule(`${LEAD}(?<key>20\\d\\d-\\d\\d-\\d\\d)`, (g) =>
    g.key && isDayKey(g.key) ? g.key : null,
  ),
  rule(
    `${LEAD}(?<date>\\d{1,2})(?<mark>[/.-])(?<month>\\d{1,2})\\k<mark>(?<year>20\\d\\d|\\d\\d)`,
    (g, { today }) =>
      comingDate(today, Number(g.date), Number(g.month), g.year),
  ),
  // "1/2" may be a half, so it needs a word before it or the end after it.
  rule(`${LEAD}(?<date>\\d{1,2})/(?<month>\\d{1,2})`, (g, { today, after }) =>
    g.lead || isEnd(after)
      ? comingDate(today, Number(g.date), Number(g.month))
      : null,
  ),
  rule(
    `${LEAD}(?:(?<which>next)\\s+)?(?<weekday>${WEEKDAY})`,
    (g, { today, after, isAhead }) => {
      const word = g.weekday?.toLowerCase() ?? "";
      const isWord = word === "sat" || word === "sun";
      if (isWord && !g.which && !g.lead && !isEnd(after)) return null;
      const isThis = isAhead || g.lead?.toLowerCase() === "this";
      const which = g.which ? "next" : isThis ? "this" : undefined;
      return comingWeekday(weekdayNumber(word), today, which);
    },
  ),
  rule(`${LEAD}(?<which>next\\s+)?weekend`, (g, { today }) => {
    if (g.which) return comingWeekday(6, today, "next");
    return weekdayOf(today) >= 6 ? today : comingWeekday(6, today);
  }),
  rule("next\\s+week", (_, { today }) => comingWeekday(1, today, "next")),
  rule("next\\s+month", (_, { today }) => {
    const [year, month] = monthOf(today);
    return dayInMonth(year + (month === 12 ? 1 : 0), (month % 12) + 1, 1);
  }),
  rule(
    "(?:by\\s+|at\\s+)?(?:the\\s+)?(?:end\\s+of\\s+(?:the\\s+|this\\s+)?month|month\\s+end)",
    (_, { today }) => dayInMonth(...monthOf(today), 31),
  ),
  rule(
    `(?:in|after)\\s+(?<count>${COUNT})\\s+(?<unit>day|week|month)s?`,
    (g, { today }) => {
      const count = countOf(g.count ?? "");
      if (g.unit?.toLowerCase() === "month") return inMonths(today, count);
      return addDays(today, count * (g.unit?.toLowerCase() === "week" ? 7 : 1));
    },
  ),
  rule(
    "(?:(?:on|by|due|before|until|till?)\\s+(?:the\\s+)?|the\\s+)(?<date>\\d{1,2})(?:st|nd|rd|th)",
    (g, { today }) => {
      const date = Number(g.date);
      if (date < 1 || date > 31) return null;
      return firstDay({ every: "month", step: 1, monthDay: date }, today);
    },
  ),
];

// ─── Repeat ─────────────────────────────────────────────────────────────────

const STEP = "(?:(?<other>other|alternate|second)\\s+|(?<count>\\d{1,2})\\s+)?";
const LIST = `(?<list>(?:${WEEKDAY})(?:(?:\\s*(?:,|&|/|and)\\s*|\\s+)(?:${WEEKDAY}))*)`;
const UNTIL = "(?:until|till?|upto|up\\s+to)";

const stepOf = (g: Groups) => (g.other ? 2 : Number(g.count ?? 1));

const weekdaysIn = (list = "") => {
  const words = list.match(new RegExp(WEEKDAY, "gi")) ?? [];
  return [...new Set(words.map(weekdayNumber))].sort((a, b) => a - b);
};

const weekly = (weekdays: number[], step = 1): Repeat | null =>
  step < 1 ? null : { every: "week", step, weekdays };

const REPEATS: Rule<Repeat>[] = [
  rule(DAILY_WORDS, () => ({ every: "day", step: 1 })),
  rule("(?:every|on|all)\\s+(?:week|working\\s+)days?|weekdays", () =>
    weekly([1, 2, 3, 4, 5]),
  ),
  rule("(?:every|on)\\s+weekends?|weekends", () => weekly([6, 7])),
  rule(`(?:every|each)\\s+${STEP}${LIST}`, (g) =>
    weekly(weekdaysIn(g.list), stepOf(g)),
  ),
  rule(`(?:on\\s+)?(?<list>(?:mon|tues|wednes|thurs|fri|satur|sun)days)`, (g) =>
    weekly(weekdaysIn(g.list)),
  ),
  rule(
    "(?:every|each)\\s+(?:month\\s+(?:on\\s+)?(?:the\\s+)?)?(?<date>\\d{1,2})(?:st|nd|rd|th)(?:\\s+of\\s+(?:the|every|each)\\s+month)?",
    (g) => {
      const monthDay = Number(g.date);
      return monthDay >= 1 && monthDay <= 31
        ? { every: "month", step: 1, monthDay }
        : null;
    },
  ),
  rule(`(?:every|each)\\s+${STEP}(?<unit>day|week|month)s?`, (g) => {
    const step = stepOf(g);
    const every = g.unit?.toLowerCase() as Repeat["every"];
    return step < 1 ? null : { every, step };
  }),
  rule("alternate\\s+days?", () => ({ every: "day", step: 2 })),
  rule("(?<word>weekly|monthly)", (g) => ({
    every: g.word?.toLowerCase() === "weekly" ? "week" : "month",
    step: 1,
  })),
];

// ─── Length ─────────────────────────────────────────────────────────────────

const HOURS =
  "(?<hours>\\d(?:\\.\\d)?|\\d\\d|an?|one|two|three)\\s*(?:hours?|hrs?|h)";
const MINUTES = "(?<minutes>\\d{1,3})\\s*(?:minutes?|mins?|m)";

const LENGTHS: Rule<number>[] = [
  rule(
    `(?<lead>for\\s+)?(?:${HOURS}(?:\\s*(?:and\\s+)?(?<rest>\\d{1,2})\\s*(?:minutes?|mins?|m))?|${MINUTES})`,
    (g, { after }) => {
      if (!g.lead && !isEnd(after)) return null;
      const hours = g.hours
        ? /^\d/.test(g.hours)
          ? Number(g.hours)
          : countOf(g.hours)
        : 0;
      const minutes = Math.round(hours * 60) + Number(g.minutes ?? g.rest ?? 0);
      return minutes >= 1 && minutes <= 24 * 60 ? minutes : null;
    },
  ),
];

// ─── The line ───────────────────────────────────────────────────────────────

interface Hit<T> {
  value: T;
  start: number;
  end: number;
}

/**
 * Reads "DBMS record friday 5pm" and "Record by monday 10am". Of two days or times the last one counts, so
 * "Monday report by friday" keeps its name. `ignored` are found words that the
 * person has turned back into plain text.
 */
export function readLine(
  text: string,
  now: Date,
  ignored: readonly string[] = [],
): ReadLine {
  const today = dayKeyOf(now);
  const plain = new Set(ignored.map((words) => words.toLowerCase()));
  const found: FoundWords[] = [];
  let rest = text;
  let isAhead = false;

  /** The last match, and of several that end there the longest. */
  const find = <T>(
    kind: FoundWords["kind"],
    rules: readonly Rule<T>[],
    isAllowed: (hit: Hit<T>) => boolean = () => true,
  ): T | null => {
    let best: Hit<T> | null = null;
    for (const { pattern, read } of rules) {
      for (const match of rest.matchAll(pattern)) {
        const start = match.index;
        const end = start + match[0].length;
        if (plain.has(text.slice(start, end).toLowerCase())) continue;
        const value = read(match.groups ?? {}, {
          today,
          isAhead,
          before: rest.slice(0, start),
          after: rest.slice(end),
        });
        if (value === null) continue;
        const hit = { value, start, end };
        if (!isAllowed(hit)) continue;
        const overlaps = best && start < best.end && end > best.start;
        const isBetter =
          !best ||
          (overlaps ? end - start > best.end - best.start : start > best.start);
        if (isBetter) best = hit;
      }
    }
    if (!best) return null;
    const { start, end, value } = best;
    found.push({ kind, start, end, text: text.slice(start, end) });
    rest = rest.slice(0, start) + TAKEN.repeat(end - start) + rest.slice(end);
    return value;
  };

  const isPast = (value: string) =>
    startOfDay(today).getTime() + minutesOf(value) * 60_000 <= now.getTime();

  const repeat = find("repeat", REPEATS);
  let clockTime = find("time", TIMES);
  isAhead = clockTime !== null && !isPast(clockTime.time);
  if (repeat) {
    const isUntil = new RegExp(`^${UNTIL}\\s`, "i");
    const until = find("repeat", DAYS, ({ start, end }) =>
      isUntil.test(rest.slice(start, end)),
    );
    if (until) repeat.until = until;
  }
  let day = find("day", DAYS);
  clockTime ??= find("time", LATE_TIMES);
  const length = find("length", LENGTHS);

  let time = clockTime?.time ?? null;
  // "at 9" in the afternoon means tonight.
  if (time && clockTime?.isGuess && (day ?? today) === today && isPast(time)) {
    const later = minutesOf(time) + 12 * 60;
    const tonight = `${pad(Math.floor(later / 60))}:${time.slice(3)}`;
    if (later < 24 * 60 && !isPast(tonight)) time = tonight;
  }

  if (repeat) {
    const first = firstDay(repeat, day ?? today);
    const isOver = !day && first === today && time !== null && isPast(time);
    day = isOver ? nextDay(repeat, today, today) : first;
    if (repeat.every === "week" && !repeat.weekdays && day)
      repeat.weekdays = [weekdayOf(day)];
    if (repeat.every === "month" && day)
      repeat.monthDay ??= Number(day.slice(8));
  } else if (time && !day) {
    day = isPast(time) ? addDays(today, 1) : today;
  }

  const left = rest
    .replace(/\uE000+/g, " ")
    .replace(/\s+([,;:.!?])/g, "$1")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:-]+|[\s,;:-]+$/g, "");
  const isDue =
    !repeat &&
    found.some(
      ({ kind, text: words }) =>
        (kind === "day" || kind === "time") && DEADLINE.test(words),
    );
  return {
    title: left || text.trim(),
    // It has a deadline, so today is a good day to begin.
    ...(isDue
      ? { day: today, time: null, due: time ? `${day}T${time}` : day }
      : { day, time, due: null }),
    repeat,
    minutes: length ?? clockTime?.minutes ?? null,
    found: found.sort((a, b) => a.start - b.start),
  };
}
