export interface PlacedWork {
  id: string;
  title: string;
  /** The number of its class. */
  number: number | null;
}

export const plainTitle = (title: string) =>
  title.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Which assignment of the other course is the same one: the same title in the
 * class with the same number, or else a title that is there only once. Each one
 * counts for a single source, so two with the same title stay two.
 */
export function findSameWork<Other extends PlacedWork>(
  sources: readonly PlacedWork[],
  existing: readonly Other[],
): Map<string, Other> {
  const same = new Map<string, Other>();
  const left = new Set(existing);
  const match = (source: PlacedWork, isThere: (other: Other) => boolean) => {
    const found = [...left].find(
      (other) =>
        plainTitle(other.title) === plainTitle(source.title) && isThere(other),
    );
    if (!found) return;
    same.set(source.id, found);
    left.delete(found);
  };

  for (const source of sources) {
    match(source, ({ number }) => number === source.number);
  }
  for (const source of sources) {
    const namesakes = sources.filter(
      ({ title }) => plainTitle(title) === plainTitle(source.title),
    );
    if (!same.has(source.id) && namesakes.length === 1) {
      match(source, () => true);
    }
  }
  return same;
}
