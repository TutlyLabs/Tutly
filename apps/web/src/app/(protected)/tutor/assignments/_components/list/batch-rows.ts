import type { RouterOutputs } from "@/trpc/react";
import { findSameWork } from "@tutly/utils/same-work";

export type StaffWork = RouterOutputs["staffWork"]["overview"]["work"][number];

export interface BatchRow {
  id: string;
  title: string;
  classNumber: number | null;
  tests: number;
  mode: StaffWork["mode"];
  /** One place for each course, `null` where the assignment is missing. */
  inBatch: (StaffWork | null)[];
}

type Work = Pick<
  StaffWork,
  "id" | "title" | "courseId" | "classNumber" | "tests" | "mode"
>;

/** The same assignment of several batches in one row, in the order they have. */
export function batchRows<T extends Work>(
  work: readonly T[],
  courseIds: readonly string[],
) {
  type Row = Omit<BatchRow, "inBatch"> & { inBatch: (T | null)[] };
  const rows: Row[] = [];
  courseIds.forEach((courseId, column) => {
    const own = work.filter((item) => item.courseId === courseId);
    const same = findSameWork(
      rows.map(({ id, title, classNumber }) => ({
        id,
        title,
        number: classNumber,
      })),
      own.map((item) => ({ ...item, number: item.classNumber, item })),
    );
    const rowOf = new Map(
      [...same].map(([rowId, { id }]) => [
        id,
        rows.find((row) => row.id === rowId)!,
      ]),
    );
    // What only this batch has goes behind the one before it.
    let next = 0;
    for (const item of own) {
      let row = rowOf.get(item.id);
      if (!row) {
        const { id, title, classNumber, tests, mode } = item;
        const inBatch = courseIds.map(() => null);
        row = { id, title, classNumber, tests, mode, inBatch };
        rows.splice(next, 0, row);
      }
      row.inBatch[column] = item;
      next = rows.indexOf(row) + 1;
    }
  });
  return rows;
}
