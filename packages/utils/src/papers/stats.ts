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
  note: "HARD" | "CHECK_ANSWER" | null;
}

/** With fewer answers a number says more about chance than the question. */
const ENOUGH = 10;
const HARD = 0.35;

const averageOf = (list: Outcome[]) =>
  list.length === 0
    ? null
    : list.reduce(
        (sum, { points, max }) =>
          sum + (max === 0 ? 0 : Math.max(0, points ?? 0) / max),
        0,
      ) / list.length;

/**
 * How a question went. `CHECK_ANSWER`: the best third of the class mostly gave
 * another answer, or did worse than the weakest third. Then usually the key is
 * wrong and not the class.
 */
export function questionStats(
  outcomes: Outcome[],
  rightIds: string[] = [],
): QuestionStats {
  const marked = outcomes.filter(({ points }) => points !== null);
  const chosen: Record<string, number> = {};
  for (const { chosen: ids = [] } of outcomes)
    for (const id of ids) chosen[id] = (chosen[id] ?? 0) + 1;
  const average = averageOf(marked);

  let note: QuestionStats["note"] = null;
  if (average !== null && marked.length >= ENOUGH) {
    const byResult = [...marked].sort((a, b) => b.overall - a.overall);
    const third = Math.ceil(byResult.length / 3);
    const best = byResult.slice(0, third);
    const weakest = byResult.slice(-third);
    const countOf = (id: string) =>
      best.filter((outcome) => outcome.chosen?.includes(id)).length;
    const right = Math.max(0, ...rightIds.map(countOf));
    const others = Object.keys(chosen).filter((id) => !rightIds.includes(id));
    const isOtherPreferred =
      rightIds.length > 0 &&
      others.some((id) => countOf(id) > right && countOf(id) > third / 2);
    const isUpsideDown =
      (averageOf(best) ?? 0) + 0.15 < (averageOf(weakest) ?? 0);
    if (isOtherPreferred || isUpsideDown) note = "CHECK_ANSWER";
    else if (average < HARD) note = "HARD";
  }
  return {
    asked: outcomes.length,
    empty: outcomes.filter(({ isEmpty }) => isEmpty).length,
    right: marked.filter(({ points, max }) => points === max && max > 0).length,
    average,
    chosen,
    note,
  };
}
