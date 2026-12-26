import type { RouterOutputs } from "@/trpc/react";
import { plural } from "@/lib/plural";
import { marksInWords } from "@tutly/utils/papers";

export type Results = RouterOutputs["papers"]["results"];
export type ResultRow = Results["rows"][number];
export type ResultQuestion = Results["questions"][number];
export type Changed = RouterOutputs["papers"]["correctAnswer"];

/** What a student has in one part. `null`: nothing of it was asked. */
export function partPoints(
  row: Pick<ResultRow, "points">,
  questions: Pick<ResultQuestion, "item" | "part">[],
  part: number,
): number | null {
  const marks = questions.flatMap(({ item, part: at }) =>
    at === part && item in row.points ? [row.points[item] ?? 0] : [],
  );
  return marks.length > 0 ? marks.reduce((sum, mark) => sum + mark, 0) : null;
}

/** The heading of a narrow column: "Short questions" as "Short". */
export const shortName = (title: string | null, index: number) => {
  const [first = "", ...rest] = (title ?? "").split(/\s+/);
  if (!first) return `Part ${index + 1}`;
  return rest.length === 0 || first.length < 3 ? title! : first;
};

/** How many answers to one question nobody has read yet. */
export const unreadIn = (rows: Pick<ResultRow, "points">[], item: string) =>
  rows.filter(({ points }) => points[item] === null).length;

const lowerFirst = (text: string) =>
  text.charAt(0).toLowerCase() + text.slice(1);

/** "274 students get half a mark more, 161 half a mark less." */
export function changeWords({ groups, students }: Changed): string {
  if (students === 0) return "No marks change.";
  const words = groups.slice(0, 3).map(({ by, students: count }, index) => {
    const who =
      index === 0
        ? `${plural(count, "student")} ${count === 1 ? "gets" : "get"} `
        : `${count.toLocaleString("en-IN")} `;
    const marks = lowerFirst(marksInWords(Math.abs(by)));
    return `${who}${marks} ${by > 0 ? "more" : "less"}`;
  });
  const rest = groups.slice(3).reduce((sum, group) => sum + group.students, 0);
  return `${[...words, ...(rest > 0 ? [`${rest} something else`] : [])].join(", ")}.`;
}

/** The marks to choose from while reading, at most nine for the keys 1 to 9. */
export function markChoices(points: number): number[] {
  const step = [25, 50, 100, 200, 500, 1000].find(
    (size) => points / size <= (size < 100 ? 2 : 8),
  );
  if (!step) return [0, points];
  const choices = [0];
  for (let mark = step; mark < points; mark += step) choices.push(mark);
  return [...choices, points];
}

/** What stands between the marks and their release, as half a sentence. */
export function beforeRelease(
  { writing, unread, late, closesAt }: Results,
  now: Date,
): string | null {
  const things = [
    closesAt && closesAt > now
      ? "the test is closed"
      : writing > 0 &&
        `${plural(writing, "student")} ${writing === 1 ? "has" : "have"} handed in`,
    unread > 0 &&
      `${plural(unread, "answer")} ${unread === 1 ? "is" : "are"} read`,
    late > 0 && `the late answers of ${plural(late, "student")} are decided`,
  ].filter((thing) => typeof thing === "string");
  if (things.length === 0) return null;
  const last = things.pop()!;
  return things.length > 0 ? `${things.join(", ")} and ${last}` : last;
}
