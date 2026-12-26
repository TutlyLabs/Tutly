import type { Db } from "@tutly/db";
import type { DrawnQuestion, Given, LogEntry, Mark } from "@tutly/utils/papers";
import { Prisma } from "@tutly/db/client";

import type { Seat } from "../../schemas/papers";
import type { Transaction } from "../idempotency";

/** `submission.data`: what the student wrote, by the number of the question. */
export interface Work {
  answers: Record<string, Given | null>;
  later: number[];
}

export interface SittingMarks {
  /** In the student's order, in hundredths. */
  points: Mark[];
  total: Mark;
  max: number;
  at: string;
}

/**
 * `submission.sitting`: everything else about one student's test. Several
 * requests change it at once, so write parts of it with `jsonb` in SQL and
 * never the whole value.
 */
export interface Sitting {
  drawn: DrawnQuestion[];
  /** Where it is open. `null`: the next device may take over. */
  seat: Seat | null;
  extraMinutes: number;
  log: LogEntry[];
  /** How often the window was left. */
  left: number;
  marks?: SittingMarks;
  /** Given by a person, by the number of the question. */
  byHand?: Record<string, { points: number; note?: string; by: string }>;
}

export const SITTING_FIELDS = {
  id: true,
  status: true,
  editTime: true,
  createdAt: true,
  submissionDate: true,
  data: true,
  sitting: true,
} as const;

export interface StoredSitting {
  id: string;
  isHandedIn: boolean;
  endsAt: Date;
  startedAt: Date;
  handedInAt: Date;
  work: Work;
  sitting: Sitting;
}

export async function findSitting(
  db: Db | Transaction,
  testId: string,
  username: string,
): Promise<StoredSitting | null> {
  const row = await db.submission.findFirst({
    where: { attachmentId: testId, enrolledUser: { username } },
    select: SITTING_FIELDS,
    orderBy: { createdAt: "asc" },
  });
  if (!row?.sitting) return null;
  return {
    id: row.id,
    isHandedIn: row.status === "SUBMITTED",
    endsAt: row.editTime,
    startedAt: row.createdAt,
    handedInAt: row.submissionDate,
    work: {
      answers: {},
      later: [],
      ...(row.data as Partial<Work> | null),
    },
    sitting: row.sitting as unknown as Sitting,
  };
}

/** The columns hold UTC without saying so. */
export const sqlTime = (at: Date) =>
  Prisma.sql`(${at.toISOString()}::timestamptz at time zone 'UTC')`;

export const sqlJson = (value: unknown) =>
  Prisma.sql`${JSON.stringify(value)}::jsonb`;

/** Longer records help nobody and would slow down every save. */
const MOST_ENTRIES = 400;

/** `s.sitting` with more lines in its record. */
export function withEntries(
  entries: LogEntry[],
  sitting: Prisma.Sql = Prisma.sql`s.sitting`,
) {
  if (entries.length === 0) return sitting;
  const left = entries.filter((entry) => entry.kind === "left").length;
  return Prisma.sql`${sitting} || jsonb_build_object(
    'log', case when jsonb_array_length(s.sitting->'log') < ${MOST_ENTRIES}
      then (s.sitting->'log') || ${sqlJson(entries)} else s.sitting->'log' end,
    'left', (s.sitting->>'left')::int + ${left}::int)`;
}
