import { z } from "zod";

import type { Db } from "@tutly/db";
import type { EventCategory, NotificationEvent } from "@tutly/db/browser";

import type { Transaction } from "../idempotency";

const SWITCH = "notifications";
const switchFor = (event: NotificationEvent) => `${SWITCH}.${event}`;

/**
 * Everything the owner has not decided stays off. Class, assignment and score
 * are on by the owner's decision.
 */
const ON_BY_DEFAULT: readonly NotificationEvent[] = [
  "CLASS_CREATED",
  "ASSIGNMENT_CREATED",
  "ASSIGNMENT_REVIEWED",
];

/** Events this server can send. For chat and notices it controls phone push only. */
export const SENDABLE_EVENTS = [
  "CLASS_CREATED",
  "ASSIGNMENT_CREATED",
  "ASSIGNMENT_REVIEWED",
  "ATTENDANCE_MISSED",
  "DIRECT_MESSAGE",
  "CHAT_MENTION",
  "COLLEGE_NOTICE",
] as const satisfies readonly NotificationEvent[];

export type SendableEvent = (typeof SENDABLE_EVENTS)[number];
export type GroupedEvent = Exclude<
  SendableEvent,
  "DIRECT_MESSAGE" | "CHAT_MENTION" | "COLLEGE_NOTICE"
>;

/** How `Events` calls what a group is about. */
export const CATEGORY_OF: Record<GroupedEvent, EventCategory> = {
  CLASS_CREATED: "CLASS_CREATION",
  ASSIGNMENT_CREATED: "ATTACHMENT_CREATION",
  ASSIGNMENT_REVIEWED: "SCORE_PUBLISHED",
  ATTENDANCE_MISSED: "ATTENDANCE_RECORDED",
};

const categoriesOf = (event: SendableEvent): EventCategory[] =>
  event in CATEGORY_OF ? [CATEGORY_OF[event as GroupedEvent]] : [];

/** Kept with the main switch. Without it only named test people are reached. */
const audienceSchema = z.object({
  everyone: z.boolean().catch(false),
  testUserIds: z.array(z.string()).catch([]),
});
export type Audience = z.infer<typeof audienceSchema>;

export interface SendingSettings {
  /** The kill switch: false stops every event at once. */
  enabled: boolean;
  audience: Audience;
  events: Record<SendableEvent, boolean>;
}

/**
 * Read from the database each time, so a change applies at once and without a
 * deploy, on every server.
 */
export async function getSendingSettings(
  db: Db | Transaction,
): Promise<SendingSettings> {
  const flags = await db.featureFlag.findMany({
    where: { key: { in: [SWITCH, ...SENDABLE_EVENTS.map(switchFor)] } },
    select: { key: true, enabled: true, payload: true },
  });
  const audience = flags.find((flag) => flag.key === SWITCH)?.payload;
  const byKey = new Map(flags.map((flag) => [flag.key, flag.enabled]));
  return {
    enabled: byKey.get(SWITCH) ?? true,
    audience: audienceSchema.parse(audience ?? {}),
    events: Object.fromEntries(
      SENDABLE_EVENTS.map((event) => [
        event,
        byKey.get(switchFor(event)) ?? ON_BY_DEFAULT.includes(event),
      ]),
    ) as Record<SendableEvent, boolean>,
  };
}

export const isInAudience = (
  { everyone, testUserIds }: Audience,
  userId: string,
): boolean => everyone || testUserIds.includes(userId);

/** Who may be told about this event, or null when it is off. */
export async function getAudience(
  db: Db | Transaction,
  event: SendableEvent,
): Promise<Audience | null> {
  const { enabled, events, audience } = await getSendingSettings(db);
  const hasReaders = audience.everyone || audience.testUserIds.length > 0;
  return enabled && events[event] && hasReaders ? audience : null;
}

/**
 * Whatever is still waiting was meant for the previous audience, so it is
 * dropped.
 */
export async function setAudience(db: Db, audience: Audience): Promise<void> {
  await db.$transaction([
    db.featureFlag.upsert({
      where: { key: SWITCH },
      create: { key: SWITCH, enabled: true, payload: audience },
      update: { payload: audience },
    }),
    ...dropWaiting(db),
  ]);
}

const dropWaiting = (db: Db, event?: SendableEvent) => [
  db.events.updateMany({
    where: {
      announceToCourseId: { not: null },
      ...(event && { eventCategory: { in: categoriesOf(event) } }),
    },
    data: { announceToCourseId: null },
  }),
  db.notification.updateMany({
    where: { pushAfter: { not: null }, ...(event && { eventType: event }) },
    data: { pushAfter: null },
  }),
];

/**
 * Turning something off also drops what is waiting, so turning it on again
 * does not release a backlog.
 */
export async function setSending(
  db: Db,
  event: SendableEvent | null,
  enabled: boolean,
): Promise<void> {
  const key = event ? switchFor(event) : SWITCH;
  await db.$transaction([
    db.featureFlag.upsert({
      where: { key },
      create: { key, enabled },
      update: { enabled },
    }),
    ...(enabled ? [] : dropWaiting(db, event ?? undefined)),
  ]);
}
