import { randomInt } from "node:crypto";
import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { SharedTracker, TrackerItem } from "../../schemas/planner";
import { initialsOf } from "../certificates";
import { isUniqueViolation } from "../idempotency";
import { isUnder18 } from "../profile/audience";

/** Without letters and digits that look alike. */
const LETTERS = "23456789abcdefghjkmnpqrstuvwxyz";
const KEY_LENGTH = 7;

/** "dsa-sheet-7kq2m9x": readable in a chat, and not to be guessed. */
function newKey(title: string): string {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  const secret = Array.from(
    { length: KEY_LENGTH },
    () => LETTERS[randomInt(LETTERS.length)],
  ).join("");
  return words ? `${words}-${secret}` : secret;
}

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
  for (let attempt = 0; ; attempt++) {
    try {
      const key = newKey(tracker.title);
      await db.tracker.update({
        where: { userId_id: { userId, id } },
        data: { shareKey: key },
      });
      return { key };
    } catch (error) {
      if (!isUniqueViolation(error) || attempt > 3) throw error;
    }
  }
}

export async function stopSharing(db: Db, userId: string, id: string) {
  await db.tracker.updateMany({
    where: { userId, id },
    data: { shareKey: null },
  });
}

/** Anybody can open a link: a first name, or initials below 18. */
export const senderOf = (
  {
    name,
    profile,
  }: { name: string; profile: { dateOfBirth: Date | null } | null },
  now = new Date(),
) =>
  isUnder18(profile?.dateOfBirth ?? null, now)
    ? initialsOf(name)
    : (name.trim().split(/\s+/)[0] ?? "");

/** What a visitor sees: the list at zero and its sender, nothing else. */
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
      user: {
        select: {
          name: true,
          disabledAt: true,
          profile: { select: { dateOfBirth: true } },
        },
      },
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
    sharedBy: senderOf(user),
  };
}
