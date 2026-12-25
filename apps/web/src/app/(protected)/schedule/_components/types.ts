import { endOfDay, startOfDay } from "date-fns";

import type { RouterOutputs } from "@/trpc/react";

type ScheduleData = RouterOutputs["schedule"]["getScheduleData"];

export type Event = ScheduleData["events"][number];
export type Holiday = ScheduleData["holidays"][number];

const DESCRIPTION_PREFIX: Record<string, string> = {
  Assignment: "Assignment added on",
  Class: "Session starts at",
};

/** Places an event in the viewer's time zone. */
export function toLocalEvent(event: Event): Event {
  const prefix = DESCRIPTION_PREFIX[event.type];
  return {
    ...event,
    ...(event.allDay && {
      startDate: startOfDay(event.startDate),
      endDate: endOfDay(event.endDate),
    }),
    ...(prefix && {
      description: `${prefix} ${event.startDate.toLocaleString()}`,
    }),
  };
}

/** A class belongs to the day it starts on, even if it runs past midnight. */
export function isOnDay(event: Event, day: Date) {
  const cell = startOfDay(day);
  const first = startOfDay(event.startDate);
  const last = event.type === "Class" ? first : startOfDay(event.endDate);
  return cell >= first && cell <= last;
}
