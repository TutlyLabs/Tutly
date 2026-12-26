import type { RouterOutputs } from "@/trpc/react";
import { getPreviewUrl } from "@/lib/constants";
import type { DayKey } from "@tutly/utils/engagement";

import type { Tracked } from "../planner/trackers";
import type { CardContent } from "@/components/week/CardCanvas";
import { sharedPath } from "../planner/hrefs";
import type { Form } from "./draw";
import type { Look } from "./looks";
import type { Thing } from "./things";
import { askOf, focusWords, weekWords } from "./words";

export type Known = RouterOutputs["planner"]["weekCard"];

export interface Choice {
  form: Form;
  look: Look;
  hasName: boolean;
  hasPhoto: boolean;
  hasHours: boolean;
}

export const hostOf = () =>
  (getPreviewUrl() || window.location.origin).replace(/\/$/, "");

/** Where the last line leads: the list, one's own page, or only Tutly. */
export function linkOf(
  known: Known | undefined,
  thing: Thing,
  shareKey: string | null,
) {
  if (thing.trackerId) return shareKey ? sharedPath(shareKey) : "/t/…";
  return known?.page ?? "";
}

const MOST_SMALL = 42;

/** Puts together what stands on the card. */
export function cardOf({
  thing,
  tracked,
  known,
  choice,
  week,
  minutes,
  shareKey,
}: {
  thing: Thing;
  tracked: Tracked | undefined;
  known: Known | undefined;
  choice: Choice;
  week: DayKey;
  minutes: number;
  /** Of the list, once there is a link. */
  shareKey: string | null;
}): CardContent {
  const person = known?.person;
  const path = linkOf(known, thing, shareKey);
  const hours = choice.hasHours && minutes > 0 ? focusWords(minutes) : "";
  const both = [thing.small, hours].filter(Boolean).join(". ");
  // Both have to fit beside the photo.
  const small =
    both.length > MOST_SMALL
      ? [thing.small.split(". ")[0], hours].join(". ")
      : both;
  return {
    form: choice.form,
    look: choice.look,
    heading: person && choice.hasName ? `${person.name}’s week` : "My week",
    dates: weekWords(week),
    words: thing.words,
    small,
    days: thing.days,
    ask: askOf(thing, tracked) || (path ? "See what I do" : "Learn with me"),
    link: `${hostOf()}${path}`.replace(/^https?:\/\//, ""),
    photo: (choice.hasPhoto && person?.photo) || null,
  };
}
