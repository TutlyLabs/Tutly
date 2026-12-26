import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { Db } from "@tutly/db";
import { titleOfCode } from "@tutly/utils/title-of-code";

import { assignmentTexts, recordWriting } from "./engagement/writing";

/** Before the id of the assignment, in the key of a draft. */
export const ASSIGNMENT_DRAFT = "assignment:";

export const DRAFT_LIMITS = {
  files: 100,
  pathLength: 200,
  bytes: 256 * 1024,
  /** Of free practice. For assignments there are only as many as those. */
  perStudent: 200,
  /** Shorter than any useful autosave, long enough to stop a runaway tab. */
  minSecondsBetween: 2,
  keepDays: 180,
} as const;

/** The code of one playground: paths and their contents. */
export type DraftFiles = Record<string, string>;

const sizeOf = (files: DraftFiles) => Buffer.byteLength(JSON.stringify(files));

export const draftFilesSchema = z
  .record(z.string().min(1).max(DRAFT_LIMITS.pathLength), z.string())
  .refine(
    (files) => Object.keys(files).length <= DRAFT_LIMITS.files,
    `A draft can have at most ${DRAFT_LIMITS.files} files`,
  )
  .refine(
    (files) => sizeOf(files) <= DRAFT_LIMITS.bytes,
    `A draft can be at most ${DRAFT_LIMITS.bytes / 1024} KB`,
  );

const textOfFiles = (files: DraftFiles) =>
  Object.keys(files)
    .sort()
    .map((path) => files[path])
    .join("\n");

const isSame = (a: DraftFiles, b: DraftFiles) => {
  const paths = Object.keys(a);
  return (
    paths.length === Object.keys(b).length &&
    paths.every((path) => a[path] === b[path])
  );
};

interface SaveDraft {
  user: { id: string; role: string; organizationId: string | null };
  key: string;
  assignment: { id: string; courseId: string | null } | null;
  files: DraftFiles;
  /** The version this was edited from; `null` when there was none. */
  basedOn: number | null;
}

export type SaveResult = {
  /** `OUTDATED`: another tab or device has saved since, nothing was stored. */
  status: "SAVED" | "OUTDATED";
  version: number;
  savedAt: Date;
};

export async function saveDraft(
  db: Db,
  { user, key, assignment, files, basedOn }: SaveDraft,
): Promise<SaveResult> {
  const where = { userId_key: { userId: user.id, key } };
  const load = () => db.playgroundDraft.findUnique({ where });
  const stored = await load();
  const outdated = (row: { version: number; updatedAt: Date }) => ({
    status: "OUTDATED" as const,
    version: row.version,
    savedAt: row.updatedAt,
  });

  const title = assignment ? null : titleOfCode(files);
  const before = stored ? (stored.files as DraftFiles) : null;
  if (stored && before && isSame(before, files)) {
    return {
      status: "SAVED",
      version: stored.version,
      savedAt: stored.updatedAt,
    };
  }
  if (stored && stored.version !== basedOn) return outdated(stored);

  const seconds = stored
    ? (Date.now() - stored.updatedAt.getTime()) / 1000
    : null;
  if (seconds !== null && seconds < DRAFT_LIMITS.minSecondsBetween) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "This was saved a moment ago. Try again in a few seconds.",
    });
  }

  if (stored) {
    const { count } = await db.playgroundDraft.updateMany({
      where: { userId: user.id, key, version: stored.version },
      data: { files, title, version: { increment: 1 } },
    });
    if (count === 0) return outdated((await load()) ?? stored);
  } else {
    const drafts = assignment
      ? 0
      : await db.playgroundDraft.count({
          where: {
            userId: user.id,
            NOT: { key: { startsWith: ASSIGNMENT_DRAFT } },
          },
        });
    if (drafts >= DRAFT_LIMITS.perStudent) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "You have too many drafts. Delete some to save a new one.",
      });
    }
    const { count } = await db.playgroundDraft.createMany({
      data: { userId: user.id, key, title, files },
      skipDuplicates: true,
    });
    const winner = await load();
    if (count === 0 && winner) return outdated(winner);
  }

  // A first draft is mostly the starter code, so only later ones can count.
  if (before && user.role === "STUDENT") {
    recordWriting(db, {
      student: user,
      courseId: assignment?.courseId ?? null,
      before: textOfFiles(before),
      after: textOfFiles(files),
      secondsSinceLastSave: seconds,
      sources: () =>
        assignment ? assignmentTexts(db, assignment.id) : Promise.resolve([]),
    });
  }
  const saved = await load();
  return {
    status: "SAVED",
    version: saved?.version ?? 1,
    savedAt: saved?.updatedAt ?? new Date(),
  };
}

/** Drafts nobody has touched for half a year. */
export async function deleteOldDrafts(db: Db, now: Date): Promise<number> {
  const age = DRAFT_LIMITS.keepDays * 24 * 60 * 60 * 1000;
  const { count } = await db.playgroundDraft.deleteMany({
    where: { updatedAt: { lt: new Date(now.getTime() - age) } },
  });
  return count;
}
