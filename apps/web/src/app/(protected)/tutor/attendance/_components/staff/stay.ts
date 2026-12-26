import { timeOfDay } from "@/lib/when";

import { plural } from "../reports/types";

type Entry = Record<string, unknown>;

const isEntry = (entry: unknown): entry is Entry =>
  typeof entry === "object" && entry !== null && !Array.isArray(entry);

const momentsOf = (joins: readonly Entry[], key: string) =>
  joins
    .flatMap((join) => {
      const value = join[key];
      const at = new Date(typeof value === "string" ? value : Number.NaN);
      return Number.isNaN(at.getTime()) ? [] : [at];
    })
    .sort((a, b) => a.getTime() - b.getTime());

/** "6:02 pm to 7:00 pm, 2 joins", and what staff said about the student. */
export function stayOf({
  attended,
  data,
}: {
  attended: boolean;
  data: readonly unknown[];
}) {
  const entries = data.flat().filter(isEntry);
  const joins = entries.filter((entry) => !("SetBy" in entry));
  const isByHand = joins.length < entries.length;
  const from = momentsOf(joins, "JoinTime")[0];
  const to = momentsOf(joins, "LeaveTime").at(-1);
  return {
    isByHand,
    words: [
      from && to && `${timeOfDay(from)} to ${timeOfDay(to)}`,
      joins.length > 1 && plural(joins.length, "join"),
      isByHand && `marked ${attended ? "present" : "absent"}`,
    ]
      .filter(Boolean)
      .join(", "),
  };
}
