import type { RouterOutputs } from "@/trpc/react";

import { firstName } from "./first-name";
import type { NeedReason } from "./needs";
import { reasonLabel } from "./needs";
import { plural } from "./plural";
import { dayName } from "./when";

export type MentorGroup = Omit<RouterOutputs["reports"]["mentor"], "mobile">;
type Missed = Extract<NeedReason, { kind: "MISSED" }>;

const SHOWN = 3;
/** From here on the day says more than the number of classes. */
const LONG_AWAY = 6;

const isMissed = (reason: NeedReason): reason is Missed =>
  reason.kind === "MISSED";

function awayWords({ inARow, attended, lastThere }: Missed, now: Date) {
  if (attended === 0 || !lastThere) return "was never there";
  return inARow > LONG_AWAY
    ? `not here since ${dayName(lastThere, now)}`
    : `missed the last ${inARow} classes`;
}

const lowerFirst = (text: string) =>
  text.charAt(0).toLowerCase() + text.slice(1);

const list = (title: string, lines: string[]) =>
  lines.length === 0
    ? []
    : [
        [
          title,
          ...lines.slice(0, SHOWN),
          ...(lines.length > SHOWN ? [`and ${lines.length - SHOWN} more`] : []),
        ].join("\n"),
      ];

/** A short text about the group of a mentor, to change before it is sent. */
export function mentorMessage(
  mentor: string,
  { needs, toMark, since, older }: MentorGroup,
  /** For a mentor of several courses. */
  course?: string,
  now = new Date(),
) {
  const group = course ? `your group in ${course}` : "your group";
  const away: string[] = [];
  const others: string[] = [];
  for (const { person, reasons } of needs) {
    const missed = reasons.find(isMissed);
    if (missed) away.push(`${person.name}, ${awayWords(missed, now)}`);
    else others.push(`${person.name}, ${lowerFirst(reasonLabel(reasons[0]!))}`);
  }
  const work = [
    ...(toMark > 0
      ? [
          plural(toMark, "hand-in") +
            (since ? `, the oldest from ${dayName(since, now)}` : ""),
        ]
      : []),
    ...(older > 0
      ? [`${plural(older, "hand-in")} from more than a month ago`]
      : []),
  ];
  const hello = `Hello ${firstName(mentor)}, `;
  if (needs.length === 0 && work.length === 0) {
    return `${hello}${group} is doing well: nobody stays away and nothing waits for a mark. Thank you!`;
  }
  return [
    `${hello}${group} this week:`,
    ...list("Not here", away),
    ...list("Could use help", others),
    ...list("To mark", work),
    needs.length > 0
      ? "Could you write to them today?"
      : "Could you mark them today?",
  ].join("\n\n");
}
