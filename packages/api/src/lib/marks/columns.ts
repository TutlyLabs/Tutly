import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { MarkColumn, SaveColumn } from "../../schemas/marks";
import type { Transaction } from "../idempotency";
import { markColumnsSchema, MOST_COLUMNS } from "../../schemas/marks";
import { withLock } from "../idempotency";

type Reader = Pick<Db, "course">;

/** Everything that writes to the marks book of a course waits for the others. */
export const lockBook = <T>(
  db: Db,
  courseId: string,
  work: (tx: Transaction) => Promise<T>,
) => withLock(db, ["marks", courseId], work);

export async function columnsOf(
  db: Reader,
  courseId: string,
): Promise<MarkColumn[]> {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { markColumns: true },
  });
  return markColumnsSchema.catch([]).parse(course?.markColumns ?? []);
}

export async function requireColumn(
  db: Reader,
  courseId: string,
  columnId: string,
) {
  const column = (await columnsOf(db, courseId)).find(
    ({ id }) => id === columnId,
  );
  if (!column) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Column not found" });
  }
  return column;
}

const store = (tx: Reader, courseId: string, columns: MarkColumn[]) =>
  tx.course.update({
    where: { id: courseId },
    data: { markColumns: columns },
    select: { id: true },
  });

/** Adds a column at the end, or changes one in its place. */
export function saveColumn(db: Db, { courseId, id, ...values }: SaveColumn) {
  return lockBook(db, courseId, async (tx) => {
    const columns = await columnsOf(tx, courseId);
    const isTaken = columns.some(
      (other) =>
        other.id !== id &&
        other.name.toLowerCase() === values.name.toLowerCase(),
    );
    if (isTaken) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `There is a column called ${values.name} already`,
      });
    }
    if (!id) {
      if (columns.length >= MOST_COLUMNS) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `A course can have ${MOST_COLUMNS} columns`,
        });
      }
      const column = { id: randomUUID(), ...values };
      await store(tx, courseId, [...columns, column]);
      return column;
    }
    const column = { id, ...values };
    if (!columns.some((other) => other.id === id)) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Column not found" });
    }
    const above = await tx.typedMark.count({
      where: { courseId, columnId: id, score: { gt: values.outOf } },
    });
    if (above > 0) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `${above === 1 ? "One mark is" : `${above} marks are`} above ${values.outOf} already`,
      });
    }
    await store(
      tx,
      courseId,
      columns.map((other) => (other.id === id ? column : other)),
    );
    return column;
  });
}

export function deleteColumn(db: Db, courseId: string, columnId: string) {
  return lockBook(db, courseId, async (tx) => {
    const columns = await columnsOf(tx, courseId);
    const { count } = await tx.typedMark.deleteMany({
      where: { courseId, columnId },
    });
    await store(
      tx,
      courseId,
      columns.filter(({ id }) => id !== columnId),
    );
    return { deleted: count };
  });
}
