/** One stay in the meeting, under the name that was typed. */
export interface Join {
  name: string;
  minutes: number;
  /** ISO moments; `null` when the report has none. */
  from: string | null;
  to: string | null;
}

/** Some people type their email address as their name. */
export const withoutEmail = (name: string) =>
  name
    .split(/\s/)
    .map((word) =>
      word.includes("@") ? word.split("@")[0]!.replace(/^[<(]/, "") : word,
    )
    .filter(Boolean)
    .join(" ");

const keyOf = ({ name, minutes, from, to }: Join) =>
  [from ?? name.toLowerCase(), to, from ? null : minutes].join("|");

/** Every stay once, so that adding the same report again changes nothing. */
export const mergeJoins = (...lists: readonly (readonly Join[])[]): Join[] => [
  ...new Map(lists.flat().map((join) => [keyOf(join), join])).values(),
];

/** The reported minutes, without time spent in the meeting on two devices. */
export function minutesOf(joins: readonly Join[]): number {
  const stays = joins
    .flatMap(({ from, to }) => {
      const [start, end] = [Date.parse(from ?? ""), Date.parse(to ?? "")];
      return end > start ? [{ start, end }] : [];
    })
    .sort((a, b) => a.start - b.start);
  let until = 0;
  let twice = 0;
  for (const { start, end } of stays) {
    twice += Math.max(0, Math.min(until, end) - start);
    until = Math.max(until, end);
  }
  const total = joins.reduce((sum, { minutes }) => sum + minutes, 0);
  return Math.max(0, Math.round(total - twice / 60_000));
}
