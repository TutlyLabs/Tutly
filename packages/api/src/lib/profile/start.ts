/** How many hand-ins a start shows, and how many it looks at to find them. */
export const START = { shown: 3, looked: 12 } as const;

interface Offer {
  waitsFor: string | null;
  testsPassed: boolean;
  reviewedAt: Date | null;
  isPage: boolean;
}

/** The best first: with proof, and among those the newest. */
export const rankForStart = <T>(items: T[], offerOf: (item: T) => Offer) =>
  items
    .filter((item) => !offerOf(item).waitsFor)
    .map((item, index) => {
      const { testsPassed, reviewedAt, isPage } = offerOf(item);
      const rank =
        index -
        (testsPassed ? 100 : 0) -
        (reviewedAt ? 100 : 0) -
        (isPage ? 40 : 0);
      return { item, rank };
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);

/** The first `count` that pass, without checking more than it needs to. */
export async function firstThat<T>(
  items: T[],
  count: number,
  passes: (item: T) => Promise<boolean>,
): Promise<T[]> {
  const found: T[] = [];
  for (let at = 0; at < items.length && found.length < count; at += count) {
    const some = items.slice(at, at + count);
    const results = await Promise.all(some.map(passes));
    found.push(...some.filter((_, index) => results[index]));
  }
  return found.slice(0, count);
}
