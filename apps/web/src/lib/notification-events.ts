import type { RouterOutputs } from "@/trpc/react";

type ConfigurableEvent =
  keyof RouterOutputs["notificationSettings"]["getSending"]["events"];

export const NOTIFICATION_EVENT_LABELS: Record<ConfigurableEvent, string> = {
  CLASS_CREATED: "New class",
  ASSIGNMENT_CREATED: "New assignment",
  ASSIGNMENT_REVIEWED: "Score published",
  ATTENDANCE_MISSED: "Missed class",
  DIRECT_MESSAGE: "Direct messages",
  CHAT_MENTION: "Mentions in groups",
};
