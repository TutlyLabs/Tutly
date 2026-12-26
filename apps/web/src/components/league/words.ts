import type { RouterOutputs } from "@/trpc/react";
import { startOfDay } from "@tutly/utils/engagement";

import { dayName, fullDate } from "@/lib/when";

export type League = RouterOutputs["league"]["current"];
export type Standing = Extract<League, { status: "JOINED" }>["standing"];
export type PastWeek = RouterOutputs["league"]["history"]["items"][number];
type Award = RouterOutputs["engagement"]["history"]["items"][number];
type Way = RouterOutputs["engagement"]["points"]["ways"][number];
export type CourseStanding = NonNullable<
  RouterOutputs["league"]["courseStanding"]
>;

const plural = new Intl.PluralRules("en", { type: "ordinal" });
const ENDINGS: Record<string, string> = { one: "st", two: "nd", few: "rd" };

export const ordinal = (n: number) =>
  `${n}${ENDINGS[plural.select(n)] ?? "th"}`;

export const pointsText = (n: number) =>
  `${n} ${Math.abs(n) === 1 ? "point" : "points"}`;

const NUMBERS = ["no", "one", "two", "three", "four", "five"];
export const inWords = (n: number) => NUMBERS[n] ?? String(n);

/** The week closes at midnight, so the last minute belongs to Sunday. */
export function endsText(endsAt: Date, now = new Date()): string {
  const lastMinute = new Date(endsAt.getTime() - 60_000);
  if (now >= endsAt) return "This week is over. The result is on its way.";
  return `Ends ${dayName(lastMinute, now)}, 11:59 pm.`;
}

export const movingUpText = (
  movingUp: number,
  nextTier: League["nextTier"],
): string | null =>
  movingUp > 0 && nextTier
    ? `Top ${movingUp} move up to ${nextTier.name}`
    : null;

/** "of 26, up 2 places" */
export function movementText(movement: number | null, players: number): string {
  if (!movement) return `of ${players}`;
  const places = Math.abs(movement) === 1 ? "place" : "places";
  const way = movement > 0 ? "up" : "down";
  return `of ${players}, ${way} ${Math.abs(movement)} ${places}`;
}

/** What it takes to get further, and nothing about falling behind. */
export function gapText({ me, rows, movingUp }: Standing): string {
  const own = rows.findIndex((row) => row.isMe);
  const mine = rows[own]?.points ?? 0;
  const above = rows.filter((row) => row.points > mine).slice(-1)[0];
  const parts: string[] = [];
  if (above && me.toNextPlace !== null) {
    parts.push(`${pointsText(me.toNextPlace)} behind ${above.name}.`);
  } else {
    const second = rows.find((row) => row.points < mine);
    const isShared = rows.some((row) => !row.isMe && row.points === mine);
    if (isShared) parts.push("You share first place.");
    else if (second)
      parts.push(
        `${pointsText(mine - second.points)} ahead of ${second.name}.`,
      );
  }
  if (me.toMoveUp === 0) parts.push("You would move up.");
  else if (me.toMoveUp !== null && movingUp > 0)
    parts.push(`${pointsText(me.toMoveUp)} to the top ${movingUp}.`);
  return parts.join(" ");
}

/**
 * Where a student is in the whole course. The lower half reads how far the
 * middle is, never a place.
 */
export function standingText(
  standing: CourseStanding,
  handInPoints: number | null,
): { fact: string; next: string } {
  const brings = handInPoints && `brings ${pointsText(handInPoints)}.`;
  switch (standing.kind) {
    case "NOT_STARTED":
      return {
        fact: brings
          ? `The first assignment ${brings}`
          : "It starts with the first assignment.",
        next: "Then you see here where you are.",
      };
    case "UPPER_HALF":
      return {
        fact: `${ordinal(standing.place)} of ${standing.total}.`,
        next: standing.isUpperQuarter
          ? "In the upper quarter."
          : "In the upper half.",
      };
    case "LOWER_HALF":
      return {
        fact: `${pointsText(standing.toMiddle)} to the middle.`,
        next: brings ? `An assignment ${brings}` : "",
      };
  }
}

/** One award, without the kind repeating what the title says. */
export function awardText(
  { kind, title, day, reason }: Award,
  codes: boolean,
): string {
  switch (kind) {
    case "ASSIGNMENT_SUBMITTED":
      return `${title}, handed in`;
    case "ASSIGNMENT_QUALITY":
      return `${title}, marks`;
    case "CLASS_ATTENDED":
      return `${title}, attended`;
    case "STUDY":
      return `${codes ? "Notes and code" : "Notes"}, ${dayName(startOfDay(day))}`;
    case "COMEBACK":
      return "Welcome back";
    case "STAFF_ADJUSTMENT":
      return reason ?? "Changed by staff";
  }
}

const WAYS: Record<Way["kind"], string> = {
  ASSIGNMENT_SUBMITTED: "Assignment handed in",
  ASSIGNMENT_QUALITY: "Good marks",
  STUDY: "Ten minutes of notes or code",
  CLASS_ATTENDED: "Class attended",
  COMEBACK: "Coming back after a break",
  STAFF_ADJUSTMENT: "Changed by staff",
};

export function wayText(
  { kind, points, countsThisWeek }: Way,
  codes: boolean,
) {
  const name =
    kind === "STUDY" && !codes ? "Ten minutes of notes" : WAYS[kind];
  return {
    name: countsThisWeek ? name : `${name}, once it is recorded`,
    value: kind === "ASSIGNMENT_QUALITY" ? `up to ${points}` : String(points),
  };
}

/** "You came 3rd of 26 with 52 points and moved up to Silver." */
export function resultText(week: PastWeek): string {
  const { place, points, groupSize, movedUpTo } = week;
  if (place === null) return `You had ${pointsText(points)}, without a place.`;
  const start = `You came ${ordinal(place)} of ${groupSize} with ${pointsText(points)}`;
  return movedUpTo
    ? `${start} and moved up to ${movedUpTo.name}.`
    : `${start}.`;
}

export const weekText = (weekKey: string) =>
  `Week of ${fullDate(startOfDay(weekKey)).replace("Monday, ", "")}`;
