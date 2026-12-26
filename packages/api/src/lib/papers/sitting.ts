import type { Db } from "@tutly/db";
import type { DrawnQuestion, Given, LogEntry, Mark } from "@tutly/utils/papers";
import { Prisma } from "@tutly/db/client";
import { isEmpty } from "@tutly/utils/papers";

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
  /** Code is still being checked, so it is counted again soon. */
  isWaiting?: boolean;
}

export interface LateAnswer {
  given: Given | null;
  /** By the clock of the device. */
  writtenAt: string;
  /** What stood there until the late one was counted. */
  before?: Given | null;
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
  awaySince?: string | null;
  /** Somebody wants to go on elsewhere and needs a word of the teacher. */
  waitsSince?: string | null;
  marks?: SittingMarks;
  /** Sent after the end. A person decides whether they count. */
  late?: {
    at: string;
    offlineSince: string | null;
    answers: Record<string, LateAnswer>;
    isCounted?: boolean;
  };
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

export const entryOf = (
  now: Date,
  kind: LogEntry["kind"],
  more: Partial<LogEntry> = {},
): LogEntry => ({ at: now.toISOString(), kind, ...more });

/** The columns hold UTC without saying so. */
export const sqlTime = (at: Date) =>
  Prisma.sql`(${at.toISOString()}::timestamptz at time zone 'UTC')`;

export const sqlJson = (value: unknown) =>
  Prisma.sql`${JSON.stringify(value)}::jsonb`;

/** Where the test of a student ended, and with how much. */
export interface HandedIn {
  at: Date;
  /** `null` once the record is deleted. */
  by: "student" | "time" | "teacher" | null;
  teacher: string | null;
  answered: number;
  questions: number;
}

const ENDS = {
  handedIn: "student",
  timeOver: "time",
  ended: "teacher",
} as const;

export function handedIn({
  sitting,
  work,
  handedInAt,
}: Pick<StoredSitting, "sitting" | "work" | "handedInAt">): HandedIn {
  const last = [...sitting.log].reverse().find((line) => line.kind in ENDS);
  return {
    at: handedInAt,
    by: last ? ENDS[last.kind as keyof typeof ENDS] : null,
    teacher: last?.kind === "ended" ? (last.by ?? null) : null,
    answered: Object.values(work.answers).filter((given) => !isEmpty(given))
      .length,
    questions: sitting.drawn.length,
  };
}

/** Longer records help nobody and would slow down every save. */
const MOST_ENTRIES = 400;

/** Where the student is after these lines, as far as they say. */
function standAfter(entries: LogEntry[]) {
  const stand: Pick<Sitting, "awaySince" | "waitsSince"> = {};
  for (const { kind, at } of entries) {
    if (kind === "left") stand.awaySince = at;
    if (kind === "waitsForTeacher") stand.waitsSince = at;
    if (kind === "returned") stand.awaySince = null;
    if (kind === "reopened" || kind === "otherDevice" || kind === "letIn")
      Object.assign(stand, { awaySince: null, waitsSince: null });
  }
  return stand;
}

/** `s.sitting` with more lines in its record, and with `more` changed. */
export function withEntries(entries: LogEntry[], more: Partial<Sitting> = {}) {
  const left = entries.filter((entry) => entry.kind === "left").length;
  return Prisma.sql`s.sitting || jsonb_build_object(
    'log', case when jsonb_array_length(s.sitting->'log') < ${MOST_ENTRIES}
      then (s.sitting->'log') || ${sqlJson(entries)} else s.sitting->'log' end,
    'left', (s.sitting->>'left')::int + ${left}::int
  ) || ${sqlJson({ ...standAfter(entries), ...more })}`;
}
