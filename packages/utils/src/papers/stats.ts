import type { Mark } from "./marking";

/** One student's answer to one question. */
export interface Outcome {
  points: Mark;
  max: number;
  isEmpty: boolean;
  /** Ids of the chosen options. */
  chosen?: string[];
  /** The share of the whole test this student reached, from 0 to 1. */
  overall: number;
}

export interface QuestionStats {
  asked: number;
  empty: number;
  /** Full marks. */
  right: number;
  /** Average share of the marks, from 0 to 1. `null` when nobody was asked. */
  average: number | null;
  /** How often each option was chosen. */
  chosen: Record<string, number>;
  /** A wrong option that most of the best third chose. */
  preferred: string | null;
  note: "HARD" | "CHECK_ANSWER" | null;
}

/** With fewer answers a number says more about chance than the question. */
const ENOUGH = 10;

const averageOf = (list: Outcome[]) =>
  list.length === 0
    ? null
    : list.reduce(
        (sum, { points, max }) =>
          sum + (max === 0 ? 0 : Math.max(0, points ?? 0) / max),
        0,
      ) / list.length;

/**
 * How a question went. `HARD`: fewer than half had it right. `CHECK_ANSWER`:
 * most of the best third chose another option, then usually the key is wrong
 * and not the class.
 */
export function questionStats(
  outcomes: Outcome[],
  rightIds: string[] = [],
): QuestionStats {
  const marked = outcomes.filter(({ points }) => points !== null);
  const chosen: Record<string, number> = {};
  for (const { chosen: ids = [] } of outcomes)
    for (const id of ids) chosen[id] = (chosen[id] ?? 0) + 1;

  const right = marked.filter(({ points, max }) => points === max && max > 0);
  let note: QuestionStats["note"] = null;
  let preferred: string | null = null;
  if (marked.length >= ENOUGH) {
    const best = [...marked]
      .sort((a, b) => b.overall - a.overall)
      .slice(0, Math.ceil(marked.length / 3));
    const others = Object.keys(chosen).filter((id) => !rightIds.includes(id));
    const mostOf = (id: string) =>
      best.filter((outcome) => outcome.chosen?.includes(id)).length >
      best.length / 2;
    if (rightIds.length > 0) preferred = others.find(mostOf) ?? null;
    if (preferred) note = "CHECK_ANSWER";
    else if (right.length < marked.length / 2) note = "HARD";
  }
  return {
    asked: outcomes.length,
    empty: outcomes.filter(({ isEmpty }) => isEmpty).length,
    right: right.length,
    average: averageOf(marked),
    chosen,
    preferred,
    note,
  };
}
