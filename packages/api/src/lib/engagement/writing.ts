import type { Db } from "@tutly/db";
import { createLogger } from "@tutly/logger";

import { isInReach, isNowhere, studyReachOf } from "./reach";
import { recordAct } from "./record-act";

const logger = createLogger("api:engagement");

/** More than this in one save was not typed. */
const MAX_INSERT = 400;
/** A fast typist, with some slack for a slow connection. */
const MAX_CHARACTERS_PER_SEC = 6;
const SLACK = 40;
/** Words in a row that must be new before they count as own writing. */
const RUN_LENGTH = 3;
/** Earlier notes that text could have been copied from. */
const EARLIER_NOTES = 20;

/** All text in an editor document, whatever its structure. */
export function textOf(document: unknown): string {
  if (typeof document !== "object" || document === null) return "";
  if (Array.isArray(document)) return document.map(textOf).join("\n");
  const { text, attrs } = document as {
    text?: unknown;
    attrs?: { noteFile?: unknown };
  };
  // The name of an added file. Nobody typed it.
  if (attrs?.noteFile) return "";
  const own = typeof text === "string" ? text : "";
  return [own, ...Object.values(document).map(textOf)]
    .filter(Boolean)
    .join(" ");
}

const withoutSpaces = (text: string) => text.replace(/\s+/g, "");

/** Lines of `text` that `other` does not have, as often as they are missing. */
function linesMissingIn(other: string, text: string): string[] {
  const left = new Map<string, number>();
  for (const line of other.split("\n")) {
    const key = withoutSpaces(line);
    left.set(key, (left.get(key) ?? 0) + 1);
  }
  return text.split("\n").flatMap((line) => {
    const key = withoutSpaces(line);
    const count = left.get(key) ?? 0;
    if (count > 0) left.set(key, count - 1);
    return key === "" || count > 0 ? [] : [key];
  });
}

/** Characters of `after` between what it shares with `before` at both ends. */
function differing(before: string, after: string): number {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) start += 1;
  let end = 0;
  while (
    end < shorter - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end += 1;
  return after.length - start - end;
}

/** Characters added or replaced, line by line. Spacing does not count. */
export function insertedCharacters(before: string, after: string): number {
  const old = linesMissingIn(after, before);
  return linesMissingIn(before, after).reduce(
    (sum, line, index) => sum + differing(old[index] ?? "", line),
    0,
  );
}

const wordsOf = (text: string) =>
  text.toLowerCase().match(/[\p{L}\p{M}\p{N}_]+/gu) ?? [];

function runsOf(text: string): Set<string> {
  const words = wordsOf(text);
  const runs = new Set<string>();
  const last = Math.max(1, words.length - RUN_LENGTH + 1);
  for (let from = 0; from < last; from += 1)
    runs.add(words.slice(from, from + RUN_LENGTH).join(" "));
  return runs;
}

/**
 * Characters the student wrote in this save. A paste counts for nothing: a big
 * one because it is too fast, one in small pieces because the whole text is
 * compared with what it could have been copied from.
 */
export function ownCharacters({
  before,
  after,
  sources,
  secondsSinceLastSave,
}: {
  before: string;
  after: string;
  sources: readonly string[];
  /** `null` for a new text. */
  secondsSinceLastSave: number | null;
}): number {
  const inserted = insertedCharacters(before, after);
  if (inserted === 0 || inserted > MAX_INSERT) return 0;
  if (
    secondsSinceLastSave !== null &&
    inserted > secondsSinceLastSave * MAX_CHARACTERS_PER_SEC + SLACK
  )
    return 0;
  const known = new Set(
    [before, ...sources].flatMap((text) => [...runsOf(text)]),
  );
  // Runs overlap, so each new one stands for one new word.
  const characters = [...runsOf(after)]
    .filter((run) => !known.has(run))
    .reduce((sum, run) => {
      const words = run.split(" ");
      return sum + words.join("").length / words.length;
    }, 0);
  return Math.min(inserted, Math.round(characters));
}

interface Student {
  id: string;
  organizationId: string | null;
}

/**
 * The course in which these notes count, or `null`. Ask before reading what a
 * text was before, so that a save costs nothing more while nobody counts it.
 */
export async function countedCourseOf(
  db: Db,
  { role, organizationId }: Student & { role: string },
  classId: string,
): Promise<string | null> {
  if (role !== "STUDENT") return null;
  const reach = await studyReachOf(db, organizationId);
  if (isNowhere(reach)) return null;
  const cls = await db.class.findUnique({
    where: { id: classId },
    select: { courseId: true },
  });
  const courseId = cls?.courseId ?? null;
  return isInReach(reach, courseId) ? courseId : null;
}

/** One save of a text the server stores, for work inside a course or free. */
interface Save {
  student: Student;
  /** `null` for practice that belongs to no course. */
  courseId: string | null;
  classId?: string;
  before: string;
  after: string;
  secondsSinceLastSave: number | null;
  /** What it could have been copied from; only read when it matters. */
  sources: () => Promise<string[]>;
}

/**
 * Call after a text is saved. Returns at once and never throws; the comparison
 * runs afterwards and only where writing counts.
 */
export function recordWriting(db: Db, save: Save): void {
  afterwards(() => compare(db, save));
}

function afterwards(work: () => Promise<void>): void {
  setImmediate(() => {
    work().catch((err: unknown) => {
      logger.error({ err }, "could not compare a saved text");
    });
  });
}

async function compare(db: Db, { sources, student, ...save }: Save) {
  const { courseId, classId } = save;
  const reach = await studyReachOf(db, student.organizationId);
  if (courseId ? !isInReach(reach, courseId) : isNowhere(reach)) return;
  if (insertedCharacters(save.before, save.after) === 0) return;
  const changed = ownCharacters({ ...save, sources: await sources() });
  if (changed === 0) return;
  const userId = student.id;
  recordAct(db, {
    type: "work.saved",
    userId,
    courseId,
    classId,
    changed,
  });
}

interface StoredNote {
  description: string | null;
  descriptionJson: unknown;
  updatedAt: Date;
}

const noteText = (note: Omit<StoredNote, "updatedAt"> | null) =>
  note ? `${note.description ?? ""}\n${textOf(note.descriptionJson)}` : "";

const taskText = (task: {
  title: string;
  details: string | null;
  detailsJson: unknown;
}) => `${task.title}\n${task.details ?? ""}\n${textOf(task.detailsJson)}`;

const taskSelect = { title: true, details: true, detailsJson: true } as const;

/** `recordWriting` for the notes of a class, in the course that counts them. */
export function recordClassNote(
  db: Db,
  student: Student,
  { courseId, classId }: { courseId: string; classId: string },
  before: StoredNote | null,
  after: StoredNote,
): void {
  afterwards(() =>
    compare(db, {
      student,
      courseId,
      classId,
      before: noteText(before),
      after: noteText(after),
      secondsSinceLastSave: before
        ? (after.updatedAt.getTime() - before.updatedAt.getTime()) / 1000
        : null,
      sources: async () => {
        const [tasks, notes] = await Promise.all([
          db.attachment.findMany({ where: { classId }, select: taskSelect }),
          db.notes.findMany({
            where: { userId: student.id, objectId: { not: classId } },
            orderBy: { updatedAt: "desc" },
            take: EARLIER_NOTES,
            select: { description: true, descriptionJson: true },
          }),
        ]);
        return [...tasks.map(taskText), ...notes.map(noteText)];
      },
    }),
  );
}

/** What an assignment says, which is not the student's own writing. */
export async function assignmentTexts(
  db: Db,
  assignmentId: string,
): Promise<string[]> {
  const task = await db.attachment.findUnique({
    where: { id: assignmentId },
    select: taskSelect,
  });
  return task ? [taskText(task)] : [];
}
