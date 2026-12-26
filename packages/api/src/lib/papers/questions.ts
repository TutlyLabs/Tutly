import type { Db } from "@tutly/db";
import type { QuestionContent } from "@tutly/utils/papers";

import type { StoredPaper } from "../../schemas/papers";
import type { Transaction } from "../idempotency";
import { readQuestion } from "../../schemas/papers";

export const questionIdsOf = (paper: Pick<StoredPaper, "parts">) => [
  ...new Set(
    paper.parts.flatMap((part) =>
      part.items.flatMap((item) => item.question ?? []),
    ),
  ),
];

/** Without what is right, for everything a student may see. */
export type AskedQuestion = Pick<QuestionContent, "kind" | "text" | "body">;

export async function loadAsked(
  db: Db | Transaction,
  ids: string[],
): Promise<Map<string, AskedQuestion>> {
  const rows = await db.question.findMany({
    where: { id: { in: ids } },
    select: { id: true, kind: true, text: true, body: true },
  });
  return new Map(
    rows.map(({ id, ...row }) => [id, row as unknown as AskedQuestion]),
  );
}

/** Exercises are shown by their title, their text comes with the exercise. */
export async function loadExerciseTitles(
  db: Db | Transaction,
  testId: string,
): Promise<Map<string, string>> {
  const rows = await db.attachment.findMany({
    where: { partOfId: testId },
    select: { id: true, title: true },
  });
  return new Map(rows.map(({ id, title }) => [id, title]));
}

/** As this test counts them, with what was corrected for it. */
export async function loadForTest(
  db: Db | Transaction,
  { corrections }: Pick<StoredPaper, "corrections">,
  ids: string[],
): Promise<Map<string, QuestionContent>> {
  const questions = await loadWithAnswers(db, ids);
  for (const [id, right] of Object.entries(corrections)) {
    const question = questions.get(id);
    if (question && "right" in question.answer)
      questions.set(id, {
        ...question,
        answer: { ...question.answer, right },
      } as QuestionContent);
  }
  return questions;
}

async function loadWithAnswers(
  db: Db | Transaction,
  ids: string[],
): Promise<Map<string, QuestionContent>> {
  const rows = await db.question.findMany({
    where: { id: { in: ids } },
    select: { id: true, kind: true, text: true, body: true, answer: true },
  });
  return new Map(rows.map((row) => [row.id, readQuestion(row)]));
}
