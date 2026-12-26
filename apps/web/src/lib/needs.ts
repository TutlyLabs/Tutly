import type { RouterOutputs } from "@/trpc/react";

import { dayName } from "./when";

export type Need = RouterOutputs["home"]["needs"]["items"][number];
export type NeedReason = Need["reasons"][number];

const TIMES = ["never", "once", "twice"];
const times = (n: number) => TIMES[n] ?? `${n} times`;

/** The reason in two or three words. */
export function reasonLabel(reason: NeedReason) {
  switch (reason.kind) {
    case "MISSED":
      return `Missed ${reason.inARow} in a row`;
    case "NOTHING_HANDED_IN":
      return "Nothing handed in";
    case "STOPPED":
      return "Stopped handing in";
    case "STUCK":
      return `Same test failed ${times(reason.times)}`;
    case "LEFT_EARLY":
      return `Left early ${times(reason.minutes.length)}`;
  }
}

/** What to know before writing to somebody. */
export function reasonDetail(reason: NeedReason, now = new Date()) {
  switch (reason.kind) {
    case "MISSED": {
      const { attended, held, inARow, lastThere } = reason;
      if (attended === 0 || !lastThere) return "Was never there";
      if (attended === held - inARow) return "Was there every time before";
      const day = dayName(lastThere, now);
      return `Last there ${/^\d/.test(day) ? `on ${day}` : day}`;
    }
    case "NOTHING_HANDED_IN":
      return null;
    case "STOPPED":
      return `Nothing since ${reason.lastWork}`;
    case "STUCK":
      return `${reason.work.topic ?? reason.work.title}, “${reason.test}”`;
    case "LEFT_EARLY": {
      const last = reason.minutes.at(-1);
      const before = reason.minutes.slice(0, -1).join(", ");
      return `Stayed ${before} and ${last} minutes`;
    }
  }
}
