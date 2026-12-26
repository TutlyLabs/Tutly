export interface ComparedLine {
  kind: "same" | "gone" | "new";
  text: string;
}

/** Lines that stay the same and are left out. */
export interface Gap {
  kind: "gap";
  count: number;
}

const AROUND = 3;
/** Fewer than this are shown, a gap would take as much room. */
const SMALLEST_GAP = 4;

/** Only what changed, with a few lines around it. */
export function foldSame(lines: ComparedLine[]): (ComparedLine | Gap)[] {
  const isNear = lines.map((_, index) =>
    lines
      .slice(Math.max(0, index - AROUND), index + AROUND + 1)
      .some(({ kind }) => kind !== "same"),
  );
  const shown: (ComparedLine | Gap)[] = [];
  for (let at = 0; at < lines.length; ) {
    let end = at;
    while (end < lines.length && !isNear[end]) end++;
    if (end - at >= SMALLEST_GAP) shown.push({ kind: "gap", count: end - at });
    else shown.push(...lines.slice(at, end));
    at = end;
    while (at < lines.length && isNear[at]) shown.push(lines[at++]!);
  }
  return shown;
}

/** More lines than this are compared as a whole, to stay quick. */
const MOST = 1500;

/** The lines of two texts in one list, with what was taken out and added. */
export function compareLines(before: string, after: string): ComparedLine[] {
  const [a, b] = [before.trimEnd().split("\n"), after.trimEnd().split("\n")];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let [endA, endB] = [a.length, b.length];
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const same = (text: string): ComparedLine => ({ kind: "same", text });
  return [
    ...a.slice(0, start).map(same),
    ...middle(a.slice(start, endA), b.slice(start, endB)),
    ...a.slice(endA).map(same),
  ];
}

function middle(a: string[], b: string[]): ComparedLine[] {
  const gone = (text: string): ComparedLine => ({ kind: "gone", text });
  const added = (text: string): ComparedLine => ({ kind: "new", text });
  if (a.length > MOST || b.length > MOST)
    return [...a.map(gone), ...b.map(added)];

  // The length of the longest common part of what is left, from each place.
  const width = b.length + 1;
  const common = new Uint16Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      common[i * width + j] =
        a[i] === b[j]
          ? common[(i + 1) * width + j + 1]! + 1
          : Math.max(common[(i + 1) * width + j]!, common[i * width + j + 1]!);

  const lines: ComparedLine[] = [];
  let [i, j] = [0, 0];
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({ kind: "same", text: a[i]! });
      i++;
      j++;
    } else if (common[(i + 1) * width + j]! >= common[i * width + j + 1]!) {
      lines.push(gone(a[i++]!));
    } else {
      lines.push(added(b[j++]!));
    }
  }
  return [...lines, ...a.slice(i).map(gone), ...b.slice(j).map(added)];
}
