import { indiaDay } from "@/lib/due-date";
import type { RouterInputs, RouterOutputs } from "@/trpc/react";
import {
  EMPTY_PAPER,
  formatMark,
  fullMarks,
  marksInWords,
  questionCount,
  type QuestionKind,
} from "@tutly/utils/papers";

export type StoredTest = RouterOutputs["papers"]["getTest"];
type SentPaper = RouterInputs["papers"]["saveTest"]["paper"];
/** The form always knows what "Run" shows, also when nobody chose it. */
export type PaperInput = SentPaper &
  Required<Pick<SentPaper, "exerciseResults">>;
export type Part = PaperInput["parts"][number];
export type Item = Part["items"][number];

/** What stands behind an item, by the id of its question or exercise. */
export type Sources = StoredTest["sources"];

export interface TestForm {
  title: string;
  details: string;
  opensAt: Date | null;
  closesAt: Date | null;
  minutes: number | null;
  paper: PaperInput;
}

export const KIND_WORDS: Record<QuestionKind | "EXERCISE", string> = {
  SINGLE_CHOICE: "One right",
  MULTIPLE_CHOICE: "Several right",
  BLANKS: "Blanks",
  MATCH: "Match",
  OUTPUT: "Output",
  TEXT: "Text",
  EXERCISE: "Code",
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Until it has a name. The list needs something to show. */
const NAMELESS = "Test without a name";

export const newId = () => crypto.randomUUID().slice(0, 8);
export const newPart = (title?: string): Part => ({
  id: newId(),
  title,
  items: [],
});

/* -------------------------------------------------------------------------- */
/* Time                                                                       */
/* -------------------------------------------------------------------------- */

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
/** "14:05", as a time field takes it. */
export const indiaClock = (moment: Date) => clock.format(moment);

export const atIndia = (day: string, time: string) =>
  new Date(`${day}T${time}:00+05:30`);

type Times = Pick<TestForm, "opensAt" | "closesAt">;

/** The end keeps its distance when the beginning moves. */
export function moveOpening({ opensAt, closesAt }: Times, to: Date): Times {
  const length =
    opensAt && closesAt && closesAt > opensAt
      ? closesAt.getTime() - opensAt.getTime()
      : 75 * MINUTE;
  return { opensAt: to, closesAt: new Date(to.getTime() + length) };
}

/** A closing time before the opening means the next day. */
export function closeAt({ opensAt, closesAt }: Times, time: string): Date {
  const day = indiaDay(closesAt ?? opensAt ?? new Date());
  const chosen = atIndia(day, time);
  return opensAt && chosen <= opensAt
    ? new Date(chosen.getTime() + DAY)
    : chosen;
}

/** Tomorrow at ten, for an hour, with a quarter of an hour to arrive. */
export function newTest(now = new Date()): TestForm {
  const opensAt = atIndia(indiaDay(now, 1), "10:00");
  return {
    title: "",
    details: "",
    opensAt,
    closesAt: new Date(opensAt.getTime() + 75 * MINUTE),
    minutes: 60,
    paper: {
      ...EMPTY_PAPER,
      parts: [newPart()],
      watch: { ...EMPTY_PAPER.watch, noPaste: true, oneDevice: true },
      needs: {},
    },
  };
}

export function formOf(test: StoredTest): TestForm {
  const { title, details, opensAt, closesAt, minutes, paper } = test;
  const { parts, shuffleQuestions, shuffleOptions, severalRight } = paper;
  const { exerciseResults, watch, needs, only, wantedAt } = paper;
  return {
    title: title === NAMELESS ? "" : title,
    details: details ?? "",
    opensAt: opensAt ?? (wantedAt ? new Date(wantedAt) : null),
    closesAt,
    minutes,
    paper: {
      parts: parts.length > 0 ? parts : [newPart()],
      shuffleQuestions,
      shuffleOptions,
      severalRight,
      exerciseResults,
      watch,
      needs,
      only,
    },
  };
}

/** For the server. As a draft no student hears of the test. */
export function toSave(
  form: TestForm,
  { testId, courseId }: { testId?: string; courseId: string },
  isPlanned: boolean,
): RouterInputs["papers"]["saveTest"] {
  const { title, details, opensAt, paper, ...times } = form;
  return {
    ...times,
    testId,
    courseId,
    title: title.trim() || NAMELESS,
    details: details.trim() || undefined,
    opensAt: isPlanned ? opensAt : null,
    paper: {
      ...paper,
      parts: paper.parts.map((part) => ({
        ...part,
        title: part.title?.trim() || undefined,
      })),
      wantedAt: isPlanned ? undefined : opensAt?.toISOString(),
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Questions                                                                  */
/* -------------------------------------------------------------------------- */

export const sourceOf = (item: Item) => item.question ?? item.exercise ?? "";

export const nameOf = (parts: Part[], index: number) =>
  parts[index]?.title?.trim() ||
  (parts.length === 1 ? "Questions" : `Part ${index + 1}`);

/** The number each part begins with, as the students count. */
export const firstNumbers = (parts: Part[]) =>
  parts.map((_, index) => questionCount({ parts: parts.slice(0, index) }) + 1);

const lowerFirst = (text: string) =>
  text.charAt(0).toLowerCase() + text.slice(1);

/** "20 questions, half a mark each", "9 of 14 at random, 1 mark each". */
export function partWords(part: Part): string {
  const { items, pick } = part;
  if (items.length === 0) return "No question yet";
  const count =
    pick !== undefined && pick < items.length
      ? `${pick} of ${items.length} at random`
      : `${items.length} ${items.length === 1 ? "question" : "questions"}`;
  const marks = new Set(items.map(({ points }) => points));
  const [first = 0] = marks;
  const each =
    marks.size === 1
      ? `${lowerFirst(marksInWords(first))}${items.length > 1 ? " each" : ""}`
      : lowerFirst(marksInWords(fullMarks({ parts: [part] })));
  const minus = part.wrong ? `, minus ${formatMark(part.wrong)} if wrong` : "";
  return `${count}, ${each}${minus}`;
}

export const allItems = ({ parts }: Pick<PaperInput, "parts">) =>
  parts.flatMap(({ items }) => items);

/** Leaves out what the test has already. A part with a random pick keeps it. */
export function addItems(
  parts: Part[],
  partId: string,
  added: { id: string; points: number; isExercise?: boolean }[],
): Part[] {
  const known = new Set(allItems({ parts }).map(sourceOf));
  const fresh = added.filter(({ id }) => !known.has(id) && known.add(id));
  return parts.map((part) => {
    if (part.id !== partId) return part;
    const [first] = part.items;
    return {
      ...part,
      items: [
        ...part.items,
        ...fresh.map(({ id, points, isExercise }) => ({
          id: newId(),
          ...(isExercise ? { exercise: id } : { question: id }),
          // Picked at random, all need the same marks.
          points: part.pick !== undefined && first ? first.points : points,
        })),
      ],
    };
  });
}

export function takeOut(parts: Part[], itemId: string): Part[] {
  return parts.map((part) => {
    const items = part.items.filter(({ id }) => id !== itemId);
    if (items.length === part.items.length) return part;
    const isPicked = part.pick !== undefined && part.pick < items.length;
    return { ...part, items, pick: isPicked ? part.pick : undefined };
  });
}

export function moveTo<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const moved = [...list];
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}

/* -------------------------------------------------------------------------- */
/* Before it can be planned                                                   */
/* -------------------------------------------------------------------------- */

export function missingOf(form: TestForm, now = new Date()): string[] {
  const { title, opensAt, closesAt, minutes, paper } = form;
  const { parts } = paper;
  const missing: string[] = [];
  if (!title.trim()) missing.push("A name");
  parts.forEach((part, index) => {
    const name = nameOf(parts, index);
    if (part.items.length === 0)
      missing.push(
        parts.length === 1 ? "A question" : `A question for the part ${name}`,
      );
    if (part.items.some(({ points }) => points <= 0))
      missing.push(`Marks for every question in ${name}`);
    if (
      part.pick !== undefined &&
      new Set(part.items.map(({ points }) => points)).size > 1
    )
      missing.push(
        `The same marks for all questions in ${name}, because they are picked at random`,
      );
  });
  if (!opensAt || !closesAt) missing.push("The day and the time");
  else if (closesAt <= opensAt) missing.push("A closing time after the start");
  else if (closesAt <= now) missing.push("A day that is still to come");
  else if (
    minutes !== null &&
    minutes * MINUTE > closesAt.getTime() - opensAt.getTime()
  )
    missing.push(
      `A later closing time: everybody has ${minutes} minutes, and it is open for less`,
    );
  return missing;
}
