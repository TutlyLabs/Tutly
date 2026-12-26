import type { NotificationEvent } from "@tutly/db/browser";
import type { Prisma } from "@tutly/db/client";
import { isLockedOut } from "@tutly/auth/enrich-session";

import { nextPushTime } from "./quiet-hours";

/** What decides whether and where a person is told. */
export const recipientSelect = {
  id: true,
  disabledAt: true,
  banned: true,
  banExpires: true,
  notificationsOff: true,
  phoneOff: true,
  quietHoursOff: true,
  deviceTokens: { select: { id: true }, take: 1 },
} satisfies Prisma.UserSelect;

export type Recipient = Prisma.UserGetPayload<{
  select: typeof recipientSelect;
}>;

export const isActive = (user: Recipient, now: Date) => !isLockedOut(user, now);

type Choices = Pick<Recipient, "notificationsOff" | "phoneOff">;

export const wantsEvent = (user: Choices, event: NotificationEvent) =>
  !user.notificationsOff.includes(event);

export const wantsOnPhone = (user: Choices, event: NotificationEvent) =>
  wantsEvent(user, event) && !user.phoneOff.includes(event);

/** Now, or the morning for those who want a quiet night. */
export const wakeTimeFor = (
  { quietHoursOff }: Pick<Recipient, "quietHoursOff">,
  now: Date,
) => (quietHoursOff ? now : nextPushTime(now));

/** When this person's phone may be told, or null when it should not be. */
export const pushTimeFor = (
  user: Recipient,
  event: NotificationEvent,
  now: Date,
): Date | null =>
  user.deviceTokens.length > 0 && wantsOnPhone(user, event)
    ? wakeTimeFor(user, now)
    : null;
