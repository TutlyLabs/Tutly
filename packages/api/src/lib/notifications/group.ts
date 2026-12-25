import type { Db } from "@tutly/db";

import type { Transaction } from "../idempotency";
import type { Announcement, Item } from "./events";
import type { Audience, GroupedEvent } from "./settings";
import { withLock } from "../idempotency";
import { EVENTS } from "./events";
import { toMessage } from "./message";
import {
  isActive,
  pushTimeFor,
  recipientSelect,
  wantsEvent,
} from "./recipients";
import { CATEGORY_OF, getAudience, isInAudience } from "./settings";

const MINUTE_MS = 60_000;

/** Quiet time that ends a group: more of the same may still be coming. */
export const SETTLE_MS = 2 * MINUTE_MS;
/** A group is sent after this long even if events keep arriving. */
const MAX_WAIT_MS = 20 * MINUTE_MS;
/** How long an item may stay unready, for example a video being processed. */
const MAX_UNREADY_MS = 12 * 60 * MINUTE_MS;
const MAX_ITEMS = 1_000;

export interface GroupResult {
  /** Set when the group is still growing. */
  checkAgainInMs?: number;
  notified: number;
  /** The first moment a phone may be notified. */
  pushFrom: Date | null;
}

const NOTHING: GroupResult = { notified: 0, pushFrom: null };

/** Announces everything that is waiting for one event in one course. */
export function sendGroup(
  db: Db,
  eventType: GroupedEvent,
  courseId: string,
  now = new Date(),
): Promise<GroupResult> {
  return withLock(db, ["notify", eventType, courseId], async (tx) => {
    const rows = await tx.events.findMany({
      where: {
        announceToCourseId: courseId,
        eventCategory: CATEGORY_OF[eventType],
      },
      orderBy: { createdAt: "asc" },
      take: MAX_ITEMS,
    });
    const waiting = rows.map((row) => ({
      ...row,
      objectId: row.eventCategoryDataId ?? "",
    }));
    const [oldest] = waiting;
    const newest = waiting[waiting.length - 1];
    if (!oldest || !newest) return NOTHING;

    const settledFor = now.getTime() - newest.createdAt.getTime();
    const waitedFor = now.getTime() - oldest.createdAt.getTime();
    if (settledFor < SETTLE_MS && waitedFor < MAX_WAIT_MS) {
      return { ...NOTHING, checkAgainInMs: SETTLE_MS - settledFor };
    }

    const close = (events: typeof waiting) =>
      tx.events.updateMany({
        where: { id: { in: events.map((event) => event.id) } },
        data: { announceToCourseId: null },
      });

    const course = await tx.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        title: true,
        isPublished: true,
        createdBy: { select: { organizationId: true } },
      },
    });
    const organizationId = course?.createdBy.organizationId;
    const audience = await getAudience(tx, eventType);
    if (!course?.isPublished || !organizationId || !audience) {
      await close(waiting);
      return NOTHING;
    }

    const items = await EVENTS[eventType].load(
      tx,
      waiting.map((event) => event.objectId),
      courseId,
    );
    const ready = items.filter((item) => item.ready);
    const unready = new Set(
      items.filter((item) => !item.ready).map((item) => item.id),
    );
    const mayStillOpen = (event: (typeof waiting)[number]) =>
      unready.has(event.objectId) &&
      now.getTime() - event.createdAt.getTime() < MAX_UNREADY_MS;
    await close(waiting.filter((event) => !mayStillOpen(event)));
    if (ready.length === 0) return NOTHING;

    const causes = new Map(
      waiting.map((row) => [row.objectId, row.causedById]),
    );
    return notify(tx, {
      eventType,
      course: { id: course.id, title: course.title },
      organizationId,
      audience,
      items: ready,
      causes,
      now,
    });
  });
}

async function notify(
  tx: Transaction,
  input: {
    eventType: GroupedEvent;
    course: { id: string; title: string };
    organizationId: string;
    audience: Audience;
    items: Item[];
    causes: Map<string, string>;
    now: Date;
  },
): Promise<GroupResult> {
  const { eventType, course, organizationId, audience, items, causes, now } =
    input;

  const enrolled = await tx.enrolledUsers.findMany({
    where: {
      courseId: course.id,
      OR: [{ endDate: null }, { endDate: { gt: now } }],
      user: { role: "STUDENT", organizationId },
    },
    select: { user: { select: recipientSelect } },
  });
  const students = new Map(
    enrolled
      .map(({ user }) => user)
      .filter(
        (user) =>
          isActive(user, now) &&
          isInAudience(audience, user.id) &&
          wantsEvent(user, eventType),
      )
      .map((user) => [user.id, user]),
  );

  const itemsFor = new Map<string, Item[]>();
  for (const item of items) {
    const recipients =
      item.recipients === "course" ? students.keys() : item.recipients;
    for (const userId of recipients) {
      if (!students.has(userId) || causes.get(item.id) === userId) continue;
      const own = itemsFor.get(userId);
      if (own) own.push(item);
      else itemsFor.set(userId, [item]);
    }
  }
  if (itemsFor.size === 0) return NOTHING;

  const texts = new Map<string, Announcement>();
  const describe = (own: Item[]) => {
    const key = own.map((item) => item.id).join();
    let text = texts.get(key);
    if (!text) {
      text = EVENTS[eventType].describe(own, course);
      texts.set(key, text);
    }
    return text;
  };

  let pushFrom: Date | null = null;
  const notifications = [...itemsFor].map(([userId, own]) => {
    const { title, body, url } = describe(own);
    const pushAfter = pushTimeFor(students.get(userId)!, eventType, now);
    if (pushAfter && (!pushFrom || pushAfter < pushFrom)) pushFrom = pushAfter;
    return {
      intendedForId: userId,
      eventType,
      mediumSent: "NOTIFICATION" as const,
      message: toMessage(title, body),
      customLink: url,
      pushAfter,
      createdAt: now,
      causedById: causes.get(own[0]!.id) ?? null,
      causedObjects: {
        courseId: course.id,
        objectIds: own.slice(0, 50).map((item) => item.id),
      },
    };
  });
  await tx.notification.createMany({ data: notifications });
  return { notified: notifications.length, pushFrom };
}
