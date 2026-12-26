import type { SendableEvent } from "./settings";

/** What a person chooses from. Several events are one kind. */
export const NOTICE_KINDS = {
  classes: ["CLASS_CREATED", "ATTENDANCE_MISSED"],
  assignments: ["ASSIGNMENT_CREATED"],
  marks: ["ASSIGNMENT_REVIEWED"],
  messages: ["DIRECT_MESSAGE", "CHAT_MENTION"],
  college: ["COLLEGE_NOTICE"],
} as const satisfies Record<string, readonly SendableEvent[]>;

export type NoticeKind = keyof typeof NOTICE_KINDS;

export const NOTICE_KIND_NAMES = Object.keys(NOTICE_KINDS) as [
  NoticeKind,
  ...NoticeKind[],
];
