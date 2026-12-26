import type { DayKey } from "@tutly/utils/engagement";
import { addDays, dayKeyOf, weekKeyOf } from "@tutly/utils/engagement";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

import { minuteWords } from "@/components/plan/words";
import type { Group, Tracked } from "../planner/trackers";
import type { Todo, WorkItem } from "../planner/types";

/** Something finished in a week, as it can stand on the card. */
export interface Thing {
  id: string;
  /** In the list to choose from. */
  title: string;
  of: string;
  /** Large on the card. */
  words: string;
  small: string;
  /** Monday to Sunday: how much was finished on each day. */
  days: number[];
  /** The list that a friend can take. */
  trackerId: string | null;
}

const SHOWN = 5;
const EVENING_HOUR = 18;
const HOUR_MS = 60 * 60_000;

/** On Sunday the week that ends, before that the one that is over. */
export function cardWeek(now: Date): DayKey {
  const monday = weekKeyOf(now);
  return dayKeyOf(now) === addDays(monday, 6) ? monday : addDays(monday, -7);
}

/** From six on Sunday until Monday. */
export function isCardTime(now: Date): boolean {
  const sixHoursOn = new Date(now.getTime() + (24 - EVENING_HOUR) * HOUR_MS);
  const sunday = addDays(weekKeyOf(now), 6);
  return dayKeyOf(now) === sunday && dayKeyOf(sixHoursOn) > sunday;
}

const NUMBERS = "No One Two Three Four Five Six Seven".split(" ");
const WEEKDAYS =
  "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(" ");

const sum = (days: readonly number[]) =>
  days.reduce((total, count) => total + count, 0);

/** "in 5 days", or "on Thursday". */
function whenWords(days: readonly number[]): string {
  const active = days.flatMap((count, index) => (count > 0 ? [index] : []));
  return active.length === 1
    ? `on ${WEEKDAYS[active[0]!]}`
    : `in ${active.length} days`;
}

const singular = (count: number, unit: string) =>
  count === 1 ? unit.replace(/s$/, "") : unit;

const sentence = (words: string) =>
  /[.!?]$/.test(words) ? words : `${words}.`;

/** "Classes 50 to 52", "Classes 48, 50 and 51". */
function classWords(numbers: readonly number[]): string {
  const sorted = [...numbers].sort((a, b) => a - b);
  const [first = 0] = sorted;
  const last = sorted.at(-1) ?? first;
  if (sorted.length === 1) return `Class ${first}`;
  if (last - first === sorted.length - 1)
    return sorted.length === 2
      ? `Classes ${first} and ${last}`
      : `Classes ${first} to ${last}`;
  return `${sorted.length} classes`;
}

export function thingsOf(
  {
    todos,
    work,
    tracked,
  }: {
    todos: readonly Todo[];
    work: readonly WorkItem[];
    tracked: readonly Tracked[];
  },
  week: DayKey,
): { things: Thing[]; days: number[] } {
  const keys = Array.from({ length: 7 }, (_, index) => addDays(week, index));
  const daysOf = (days: readonly (DayKey | null)[]) =>
    keys.map((key) => days.filter((day) => day === key).length);
  const dayOf = (at: Date | null) => at && dayKeyOf(at);

  const doneWork = work.filter(({ doneAt }) => {
    const day = dayOf(doneAt);
    return day !== null && keys.includes(day);
  });
  const doneTodos = todos.filter(({ doneAt }) => {
    const day = dayOf(doneAt);
    return day !== null && keys.includes(day);
  });
  const ticksOf = ({ ticked }: Tracked, { items }: Pick<Group, "items">) =>
    daysOf(items.map(({ id }) => ticked.get(id)?.day ?? null));

  /** Everything together, for what happened only once. */
  const all = daysOf([
    ...doneWork.map(({ doneAt }) => dayOf(doneAt)),
    ...doneTodos.map(({ doneAt }) => dayOf(doneAt)),
    ...tracked.flatMap((item) =>
      item.tracker.kind === "LIST"
        ? [...item.ticked.values()].map(({ day }) => day)
        : [...item.days.keys()],
    ),
  ]);

  const things: Thing[] = [];

  // Parts of a list that were finished in this week come first.
  for (const item of tracked) {
    const { tracker, groups } = item;
    if (tracker.kind !== "LIST") continue;
    for (const [index, group] of groups.entries()) {
      const days = ticksOf(item, group);
      const count = sum(days);
      if (count === 0 || group.done < group.items.length) continue;
      const title = group.name ?? tracker.title;
      const amount = `${count} ${singular(count, tracker.unit || "items")}`;
      things.push({
        id: `${tracker.id}:${index}`,
        title,
        of: `${amount}, ${tracker.title}`,
        words: `${sentence(title)} Done.`,
        small: `${amount} ${whenWords(days)}`,
        days,
        trackerId: tracker.id,
      });
    }
  }

  // Todos with steps. One without is too small to show, or too private.
  for (const todo of todos) {
    const steps = doneTodos.filter(({ parentId }) => parentId === todo.id);
    if (todo.parentId || steps.length < 2) continue;
    const days = daysOf(steps.map(({ doneAt }) => dayOf(doneAt)));
    const [name = todo.title] = todo.title.split(/:\s/);
    things.push({
      id: todo.id,
      title: name,
      of: `${steps.length} steps`,
      words: todo.doneAt
        ? `${sentence(name)} Done.`
        : `${NUMBERS[steps.length] ?? steps.length} steps. ${sentence(name)}`,
      small: `${steps.length} steps ${whenWords(days)}`,
      days,
      trackerId: null,
    });
  }

  for (const { key, kind, title, tests, course } of doneWork) {
    if (kind !== "ASSIGNMENT") continue;
    const isAll = tests !== null && tests.passed === tests.total;
    things.push({
      id: key,
      title,
      of: course.title,
      words: sentence(title),
      small: isAll
        ? `Handed in. ${tests.total} of ${tests.total} tests pass`
        : "Handed in",
      days: all,
      trackerId: null,
    });
  }

  for (const { tracker, days: byDay, ticked } of tracked) {
    const { kind, unit, title, id } = tracker;
    if (kind === "LIST") {
      const days = daysOf([...ticked.values()].map(({ day }) => day));
      const count = sum(days);
      if (count === 0 || things.some((thing) => thing.trackerId === id))
        continue;
      const amount = `${count} ${singular(count, unit || "items")}`;
      things.push({
        id,
        title: amount,
        of: title,
        words: `${sentence(amount)} ${sentence(title)}`,
        small: `${ticked.size} of ${tracker.items.length} so far`,
        days,
        trackerId: id,
      });
      continue;
    }
    const days = keys.map((key) => byDay.get(key) ?? 0);
    const count = sum(days);
    if (count === 0) continue;
    const active = days.filter((amount) => amount > 0).length;
    const isYesNo = kind === "DAILY";
    const amount = unit === "minutes" ? minuteWords(count) : `${count} ${unit}`;
    const inWords = `${NUMBERS[active]} ${singular(active, "days")}`;
    things.push({
      id,
      title: isYesNo ? `${inWords} of ${title}` : amount,
      of: isYesNo ? "Every day" : title,
      words: isYesNo
        ? sentence(`${inWords} of ${title}`)
        : `${sentence(amount)} ${sentence(title)}`,
      small: isYesNo ? "One day at a time" : `${amount} ${whenWords(days)}`,
      days,
      trackerId: id,
    });
  }

  const byCourse = new Map<string, WorkItem[]>();
  for (const item of doneWork) {
    if (item.kind === "ASSIGNMENT") continue;
    const list = byCourse.get(item.course.id) ?? [];
    byCourse.set(item.course.id, [...list, item]);
  }
  for (const [id, classes] of byCourse) {
    const { course } = classes[0]!;
    const days = daysOf(classes.map(({ doneAt }) => dayOf(doneAt)));
    const numbers = classes.flatMap(
      ({ classNumber, title }) => classNumber ?? numberInTitle(title) ?? [],
    );
    const title =
      numbers.length === classes.length
        ? classWords(numbers)
        : classes.length === 1
          ? classTitle(classes[0]!.title)
          : `${classes.length} classes`;
    things.push({
      id: `classes:${id}`,
      title,
      of: course.title,
      words: sentence(title),
      small: `${course.title}, ${whenWords(days)}`,
      days,
      trackerId: null,
    });
  }
  return { things: things.slice(0, SHOWN), days: all };
}

/** What a student writes themselves. */
export function ownThing(words: string, days: number[]): Thing {
  const count = sum(days);
  return {
    id: "own",
    title: words,
    of: "",
    words,
    small:
      count > 0
        ? `${count} ${singular(count, "things")} done ${whenWords(days)}`
        : "",
    days,
    trackerId: null,
  };
}
