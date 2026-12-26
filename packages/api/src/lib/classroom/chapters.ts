import type { Db } from "@tutly/db";
import type { Chapter } from "@tutly/utils/chapters";
import { Prisma } from "@tutly/db/client";
import { tidyChapters } from "@tutly/utils/chapters";

import { chaptersSchema } from "../../schemas/classroom";
import { withLock } from "../idempotency";

/** The stored value of `Video.timeStamps`. */
export const readChapters = (stored: unknown): Chapter[] =>
  chaptersSchema.safeParse(stored).data ?? [];

export const storedChapters = (chapters: readonly Chapter[]) =>
  chapters.length > 0
    ? chapters.map(({ at, title }) => ({ at, title }))
    : Prisma.DbNull;

/** Two people can add chapters to one video at the same time. */
export function changeChapters(
  db: Db,
  videoId: string,
  change: (chapters: Chapter[]) => Chapter[],
): Promise<Chapter[]> {
  return withLock(db, ["chapters", videoId], async (tx) => {
    const { timeStamps } = await tx.video.findUniqueOrThrow({
      where: { id: videoId },
      select: { timeStamps: true },
    });
    const chapters = tidyChapters(change(readChapters(timeStamps)));
    await tx.video.update({
      where: { id: videoId },
      data: { timeStamps: storedChapters(chapters) },
      select: { id: true },
    });
    return chapters;
  });
}
