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
