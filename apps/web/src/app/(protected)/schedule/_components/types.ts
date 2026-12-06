import type { RouterOutputs } from "@/trpc/react";

type ScheduleData = RouterOutputs["schedule"]["getScheduleData"];

export type Event = ScheduleData["events"][number];
export type Holiday = ScheduleData["holidays"][number];

export const eventTone = (type: string) =>
  type === "Holiday"
    ? "bg-info/12 text-info"
    : type === "Assignment"
      ? "bg-warning/12 text-warning"
      : "bg-primary/10 text-primary";

export const eventBlockTone = (type: string) =>
  type === "Holiday"
    ? "bg-[color-mix(in_oklab,var(--info)_14%,var(--card))] text-info hover:bg-[color-mix(in_oklab,var(--info)_22%,var(--card))]"
    : type === "Assignment"
      ? "bg-[color-mix(in_oklab,var(--warning)_14%,var(--card))] text-warning hover:bg-[color-mix(in_oklab,var(--warning)_22%,var(--card))]"
      : "bg-[color-mix(in_oklab,var(--primary)_12%,var(--card))] text-primary hover:bg-[color-mix(in_oklab,var(--primary)_20%,var(--card))]";

export const eventDot = (type: string) =>
  type === "Holiday"
    ? "bg-info"
    : type === "Assignment"
      ? "bg-warning"
      : "bg-primary";
