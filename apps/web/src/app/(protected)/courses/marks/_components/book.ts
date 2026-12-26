import type { RouterOutputs } from "@/trpc/react";

import { marksHref } from "./hrefs";
import type { Score } from "./pasted-marks";

export type Book = RouterOutputs["marks"]["book"];
export type BookStudent = Book["students"][number];
export type Column = Book["columns"][number];

/** Without a score the mark is taken away. */
export interface NewMark {
  username: string;
  score: Score | undefined;
}

/** What stands in a cell: a number, "Ab" for absent, or nothing yet. */
export const markText = (score: Score | undefined) =>
  score === undefined ? "" : score === null ? "Ab" : String(score);

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/** Of those who have a number. Somebody absent does not pull it down. */
export function averageOf(scores: readonly (Score | undefined)[]) {
  const numbers = scores.filter((score) => typeof score === "number");
  if (numbers.length === 0) return null;
  return oneDecimal(numbers.reduce((a, b) => a + b, 0) / numbers.length);
}

export const scoreIn = (columnId: string) => (student: BookStudent) =>
  student.marks[columnId]?.score;

export const lacksIn = (book: Book, columnId: string) =>
  book.students.filter((student) => scoreIn(columnId)(student) === undefined);

/** The book with some marks of one column written over. */
export function withMarks(
  book: Book,
  columnId: string,
  marks: readonly NewMark[],
): Book {
  const scoreOf = new Map(marks.map((mark) => [mark.username, mark.score]));
  return {
    ...book,
    students: book.students.map((student) => {
      const { username } = student.person;
      if (!scoreOf.has(username)) return student;
      const { [columnId]: _, ...others } = student.marks;
      const score = scoreOf.get(username);
      return {
        ...student,
        marks:
          score === undefined ? others : { ...others, [columnId]: { score } },
      };
    }),
  };
}

/** A column as it is shown, whether its marks are typed or come from Tutly. */
export interface Shown {
  id: string;
  name: string;
  /** "of 30", under the name. */
  detail: string | null;
  isTyped?: boolean;
  /** Where its marks are typed. */
  href?: string;
  unit?: string;
  valueOf: (student: BookStudent) => Score | undefined;
  isWaiting?: (student: BookStudent) => boolean;
  /** Does not belong to the marks, so it is grey. */
  isQuiet?: boolean;
}

export function shownColumns(book: Book, courseId: string): Shown[] {
  const typed = book.columns.map(({ id, name, outOf }) => ({
    id,
    name,
    detail: `of ${outOf}`,
    isTyped: true,
    href: book.canType ? marksHref(courseId, id) : undefined,
    valueOf: scoreIn(id),
  }));
  return [
    ...typed,
    ...(book.hasWork
      ? [
          {
            id: "work",
            name: "Assignments",
            detail: "of 10",
            valueOf: ({ work: { average } }: BookStudent) =>
              average === null ? undefined : oneDecimal(average),
            isWaiting: ({ work }: BookStudent) => work.waiting > 0,
          },
        ]
      : []),
    ...(book.hasAttendance
      ? [
          {
            id: "attendance",
            name: "Attendance",
            detail: null,
            unit: "%",
            isQuiet: true,
            valueOf: ({ attendance }: BookStudent) => attendance ?? undefined,
          },
        ]
      : []),
  ];
}

export const shownText = ({ valueOf, unit = "" }: Shown, one: BookStudent) => {
  const text = markText(valueOf(one));
  return text ? text + unit : "–";
};
