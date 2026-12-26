import type { Db } from "@tutly/db";
import { outcomeNumbers } from "@tutly/utils/papers";

import type { StoredOutcomes } from "../../schemas/outcomes";
import type { Transaction } from "../idempotency";
import { storedOutcomesSchema } from "../../schemas/outcomes";
import { readPaper } from "../../schemas/papers";

export async function storedOutcomes(
  db: Db | Transaction,
  courseId: string,
): Promise<StoredOutcomes> {
  const { outcomes } = await db.course.findUniqueOrThrow({
    where: { id: courseId },
    select: { outcomes: true },
  });
  return outcomes === null
    ? { list: [], of: {} }
    : storedOutcomesSchema.parse(outcomes);
}

export interface AskedInCourse {
  id: string;
  /** Of the paper, for the answers. */
  item: string;
  text: string;
  test: { id: string; title: string };
  number: number;
  isPicked: boolean;
  /** Mostly one. A paper can name several. */
  outcomes: number[];
}

const firstLine = (text: string) =>
  text.trim().split("\n")[0]!.trim().slice(0, 300);

/** Every question of the planned tests, with the outcome it belongs to. */
export async function askedInCourse(
  db: Db | Transaction,
  courseId: string,
  { list, of }: StoredOutcomes,
): Promise<AskedInCourse[]> {
  const tests = await db.attachment.findMany({
    where: { courseId, attachmentType: "TEST", opensAt: { not: null } },
    select: { id: true, title: true, paper: true },
    orderBy: [{ opensAt: "asc" }, { id: "asc" }],
  });
  const papers = tests.map(({ paper, ...test }) => ({
    test,
    parts: readPaper(paper).parts,
  }));
  const ids = papers.flatMap(({ parts }) =>
    parts.flatMap(({ items }) =>
      items.flatMap(({ question, exercise }) => question ?? exercise ?? []),
    ),
  );
  const [questions, exercises] = await Promise.all([
    db.question.findMany({
      where: { id: { in: ids } },
      select: { id: true, text: true, outcome: true },
    }),
    db.attachment.findMany({
      where: { id: { in: ids } },
      select: { id: true, title: true },
    }),
  ]);
  const known = new Map<string, { text: string; outcome: string | null }>([
    ...exercises.map(
      ({ id, title }) => [id, { text: title, outcome: null }] as const,
    ),
    ...questions.map(({ id, ...question }) => [id, question] as const),
  ]);
  const numbers = list.map(({ number }) => number);

  return papers.flatMap(({ test, parts }) => {
    let number = 0;
    return parts.flatMap(({ items, pick = items.length }) =>
      items.flatMap((item) => {
        number += 1;
        const id = item.question ?? item.exercise;
        const asked = id && known.get(id);
        if (!asked) return [];
        const chosen = of[id];
        return {
          id,
          item: item.id,
          text: firstLine(asked.text),
          test,
          number,
          isPicked: pick < items.length,
          outcomes:
            chosen === undefined
              ? outcomeNumbers(asked.outcome, numbers)
              : [chosen ?? []].flat(),
        };
      }),
    );
  });
}
