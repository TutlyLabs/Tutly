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

export async function loadWithAnswers(
  db: Db | Transaction,
  ids: string[],
): Promise<Map<string, QuestionContent>> {
  const rows = await db.question.findMany({
    where: { id: { in: ids } },
    select: { id: true, kind: true, text: true, body: true, answer: true },
  });
  return new Map(rows.map((row) => [row.id, readQuestion(row)]));
}
