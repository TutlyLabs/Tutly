/** Seconds of a video that were seen, from and until. */
export type Range = [number, number];

const MAX_RANGES = 200;

export const lengthOfRanges = (ranges: readonly Range[]) =>
  ranges.reduce((total, [from, until]) => total + until - from, 0);

/** Sorted and without overlaps. */
export function joinRanges(ranges: readonly Range[]): Range[] {
  const joined: Range[] = [];
  const sorted = ranges
    .filter(([from, until]) => until > from)
    .sort((a, b) => a[0] - b[0]);
  for (const [from, until] of sorted) {
    const last = joined[joined.length - 1];
    if (last && from <= last[1] + 1) last[1] = Math.max(last[1], until);
    else joined.push([from, until]);
  }
  if (joined.length <= MAX_RANGES) return joined;
  return joined
    .sort((a, b) => b[1] - b[0] - (a[1] - a[0]))
    .slice(0, MAX_RANGES)
    .sort((a, b) => a[0] - b[0]);
}

/** Adds what is new in `seen`, up to `budgetSec` seconds of it. */
export function addRanges(
  known: readonly Range[],
  seen: readonly Range[],
  budgetSec: number,
): Range[] {
  let ranges = joinRanges(known);
  let left = Math.max(0, Math.floor(budgetSec));
  for (const [from, until] of joinRanges(seen)) {
    const gaps: Range[] = [];
    let at = from;
    for (const [start, end] of ranges) {
      if (start > at) gaps.push([at, Math.min(start, until)]);
      at = Math.max(at, end);
      if (at >= until) break;
    }
    if (at < until) gaps.push([at, until]);
    for (const [start, end] of gaps) {
      const size = Math.min(end - start, left);
      if (size <= 0) continue;
      left -= size;
      ranges = joinRanges([...ranges, [start, start + size]]);
    }
  }
  return ranges;
}

/** Whatever is stored, only well-formed ranges come back. */
export function parseRanges(value: unknown): Range[] {
  if (!Array.isArray(value)) return [];
  return joinRanges(
    value.filter(
      (range): range is Range =>
        Array.isArray(range) &&
        range.length === 2 &&
        range.every((at) => Number.isInteger(at) && at >= 0),
    ),
  );
}
