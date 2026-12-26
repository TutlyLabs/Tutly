import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { SharedTracker, TrackerItem } from "../../schemas/planner";
import { firstNameOf, keepNewKey } from "../share-key";

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "This list is not shared" });

/** The link of a tracker. It stays the same until sharing is switched off. */
export async function shareTracker(db: Db, userId: string, id: string) {
  const tracker = await db.tracker.findFirst({
    where: { userId, id, deletedAt: null },
    select: { title: true, shareKey: true },
  });
  if (!tracker) throw notFound();
  if (tracker.shareKey) return { key: tracker.shareKey };
  const key = await keepNewKey(tracker.title, (shareKey) =>
    db.tracker.update({
      where: { userId_id: { userId, id } },
      data: { shareKey },
    }),
  );
  return { key };
}

export async function stopSharing(db: Db, userId: string, id: string) {
  await db.tracker.updateMany({
    where: { userId, id },
    data: { shareKey: null },
  });
}

/** What a visitor sees: the list at zero and a first name, nothing else. */
export async function sharedTracker(
  db: Db,
  key: string,
): Promise<SharedTracker> {
  const tracker = await db.tracker.findUnique({
    where: { shareKey: key },
    select: {
      title: true,
      icon: true,
      kind: true,
      unit: true,
      perDay: true,
      items: true,
      deletedAt: true,
      user: { select: { name: true, disabledAt: true } },
    },
  });
  if (!tracker || tracker.deletedAt || tracker.user.disabledAt)
    throw notFound();
  const { title, icon, kind, unit, perDay, items, user } = tracker;
  return {
    title,
    icon,
    kind,
    unit,
    perDay,
    items: items as unknown as TrackerItem[],
    sharedBy: firstNameOf(user.name),
  };
}
