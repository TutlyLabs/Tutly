import type { Db } from "@tutly/db";
import type { NotificationEvent } from "@tutly/db/browser";

import type { PushMessage, PushSenders } from "../push";
import type { SendableEvent } from "./settings";
import { getPushSenders, sendToUsers } from "../push";
import { splitMessage } from "./message";
import {
  isActive,
  recipientSelect,
  wakeTimeFor,
  wantsOnPhone,
} from "./recipients";
import { getSendingSettings, isInAudience } from "./settings";

const MINUTE_MS = 60_000;
const BATCH = 400;
/** A push that could not be sent for this long is old news. */
const MAX_AGE_MS = 24 * 60 * MINUTE_MS;
const RETRY_MS = 5 * MINUTE_MS;
/** If a sender stops half way, another one takes over after this long. */
const LEASE_MS = 10 * MINUTE_MS;

interface DuePush {
  id: string;
  userId: string;
  eventType: NotificationEvent;
  message: string | null;
  url: string | null;
  readAt: Date | null;
  createdAt: Date;
}

/** Takes pushes that are due. Two servers never take the same one. */
function claim(db: Db, now: Date) {
  const lease = new Date(now.getTime() + LEASE_MS);
  return db.$queryRaw<DuePush[]>`
    update "Notification" set "pushAfter" = ${lease}
    where id in (
      select id from "Notification"
      where "pushAfter" <= ${now}
      order by "intendedForId", "createdAt"
      limit ${BATCH}
      for update skip locked
    )
    returning id, "intendedForId" as "userId", "eventType", message,
      "customLink" as url, "readAt", "createdAt"`;
}

/** Checked again here, because much can change overnight. */
async function findWanted(db: Db, pushes: DuePush[], now: Date) {
  const [{ enabled, events, audience }, users] = await Promise.all([
    getSendingSettings(db),
    db.user.findMany({
      where: { id: { in: [...new Set(pushes.map((push) => push.userId))] } },
      select: recipientSelect,
    }),
  ]);
  const byId = new Map(users.map((user) => [user.id, user]));
  return pushes.flatMap((push) => {
    const user = byId.get(push.userId);
    const isWanted =
      enabled &&
      events[push.eventType as SendableEvent] &&
      isInAudience(audience, push.userId) &&
      push.readAt === null &&
      now.getTime() - push.createdAt.getTime() <= MAX_AGE_MS &&
      user !== undefined &&
      isActive(user, now) &&
      wantsOnPhone(user, push.eventType);
    return isWanted ? [{ push, wakeAt: wakeTimeFor(user, now) }] : [];
  });
}

/** Several pushes for one person become one. */
export function summarize(pushes: readonly DuePush[]): PushMessage {
  const texts = pushes.map((push) => splitMessage(push.message ?? ""));
  const [first] = pushes;
  if (pushes.length === 1) {
    return {
      ...texts[0]!,
      url: first!.url ?? "/notifications",
      collapseId: first!.id,
    };
  }
  const titles = [...new Set(texts.map((text) => text.title))];
  return {
    title: `${pushes.length} new updates`,
    body: titles.slice(0, 3).join(", "),
    url: "/notifications",
    collapseId: first!.id,
  };
}

/** Sends every push that is due and returns how many people got one. */
export async function sendDuePushes(
  db: Db,
  {
    now = () => new Date(),
    senders = getPushSenders(),
  }: { now?: () => Date; senders?: PushSenders } = {},
): Promise<number> {
  let sent = 0;
  for (;;) {
    const at = now();
    const claimed = await claim(db, at);
    if (claimed.length === 0) return sent;

    const setNext = async (
      pushes: readonly DuePush[],
      pushAfter: Date | null,
    ) => {
      if (pushes.length === 0) return;
      await db.notification.updateMany({
        where: { id: { in: pushes.map((push) => push.id) } },
        data: { pushAfter },
      });
    };

    const found = await findWanted(db, claimed, at);
    const known = new Set(found.map(({ push }) => push));
    await setNext(
      claimed.filter((push) => !known.has(push)),
      null,
    );

    // A late job must not wake anyone up who wants a quiet night.
    const asleep = found.filter(({ wakeAt }) => wakeAt > at);
    const [first] = asleep;
    if (first) {
      await setNext(
        asleep.map(({ push }) => push),
        first.wakeAt,
      );
    }
    const wanted = found.flatMap(({ push, wakeAt }) =>
      wakeAt > at ? [] : [push],
    );
    if (wanted.length === 0) continue;

    const byUser = new Map<string, DuePush[]>();
    for (const push of wanted) {
      byUser.set(push.userId, [...(byUser.get(push.userId) ?? []), push]);
    }
    const outcomes = await sendToUsers(
      db,
      new Map([...byUser].map(([userId, own]) => [userId, summarize(own)])),
      senders,
    );
    const mustRetry = (push: DuePush) => outcomes.get(push.userId) === "retry";
    await setNext(
      wanted.filter((push) => !mustRetry(push)),
      null,
    );
    await setNext(wanted.filter(mustRetry), new Date(at.getTime() + RETRY_MS));
    sent += [...outcomes.values()].filter((o) => o === "sent").length;
  }
}
