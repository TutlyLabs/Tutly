import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { Transaction } from "../idempotency";
import { sqlTime } from "./sitting";

/** Tells these rows apart from marks that somebody typed in. */
export const SOURCE = "TIMED_TEST";

/**
 * The rounded total for the sums of other pages. Everything that shows a test
 * itself reads the exact marks from `sitting`.
 */
export async function publishTotals(
  db: Db | Transaction,
  testId: string,
  submissionIds?: string[],
): Promise<void> {
  const only = submissionIds
    ? Prisma.sql`s.id in (${Prisma.join(submissionIds)})`
    : Prisma.sql`true`;
  const now = sqlTime(new Date());
  await db.$executeRaw`
    insert into "Point" (id, category, score, "maxScore", source,
      "submissionId", "createdAt", "updatedAt")
    select gen_random_uuid()::text, 'OTHER',
      floor(((s.sitting->'marks'->>'total')::int + 50) / 100.0)::int,
      floor(((s.sitting->'marks'->>'max')::int + 50) / 100.0)::int,
      ${SOURCE}, s.id, ${now}, ${now}
    from submission s
    where s."attachmentId" = ${testId} and s.status = 'SUBMITTED' and ${only}
      and jsonb_typeof(s.sitting->'marks'->'total') = 'number'
    on conflict ("submissionId", category) do update
      set score = excluded.score, "maxScore" = excluded."maxScore",
        "updatedAt" = excluded."updatedAt"`;
}
