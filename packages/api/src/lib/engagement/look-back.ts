import type { Db } from "@tutly/db";

import type { Earned } from "./awards";
import { settleAssignment, settleClass } from "./awards";
import { coursesWith } from "./reach";

/** One assignment or class with something recorded. */
export interface RecordedItem {
  /** Sorts in the order the items are settled. */
  position: string;
  settle: (now: Date) => Promise<Earned[]>;
}

const PAGE = 50;

/** The next items of a course after `position`, in a fixed order. */
export async function recordedItems(
  db: Db,
  courseId: string,
  position: string | null,
  since?: Date,
): Promise<RecordedItem[]> {
  const recently = since ? { gte: since } : undefined;
  const [step = "1", ...rest] = (position ?? "1:").split(":");
  const cursor = rest.join(":");
  const page = {
    select: { id: true },
    orderBy: { id: "asc" },
    take: PAGE,
  } as const;

  if (step === "1") {
    const work = await db.attachment.findMany({
      where: {
        id: { gt: cursor },
        attachmentType: "ASSIGNMENT",
        OR: [{ courseId }, { courseId: null, class: { courseId } }],
        submissions: {
          some: {
            status: "SUBMITTED",
            // An empty condition inside OR would match nothing.
            ...(recently
              ? {
                  OR: [
                    { updatedAt: recently },
                    { points: { some: { updatedAt: recently } } },
                  ],
                }
              : {}),
          },
        },
      },
      ...page,
    });
    if (work.length > 0) {
      return work.map(({ id }) => ({
        position: `1:${id}`,
        settle: (now) => settleAssignment(db, id, now),
      }));
    }
    return recordedItems(db, courseId, "2:", since);
  }

  const classes = await db.class.findMany({
    where: {
      id: { gt: cursor },
      courseId,
      Attendence: { some: { updatedAt: recently } },
    },
    ...page,
  });
  return classes.map(({ id }) => ({
    position: `2:${id}`,
    settle: (now) => settleClass(db, id, now),
  }));
}

/** Repairs what a lost act left behind since then. Safe to repeat. */
export async function settleRecent(
  db: Db,
  now: Date,
  since: Date,
): Promise<Earned[]> {
  const earned: Earned[] = [];
  for (const { id } of await coursesWith(db, "engagement.points")) {
    let items = await recordedItems(db, id, null, since);
    while (items.length > 0) {
      for (const item of items) earned.push(...(await item.settle(now)));
      const [last] = items.slice(-1);
      items = await recordedItems(db, id, last?.position ?? null, since);
    }
  }
  return earned;
}
