/** Works through a long list a few at a time. `isOver` stops it in between. */
export async function inLanes<T>(
  items: readonly T[],
  lanes: number,
  work: (item: T) => Promise<unknown>,
  isOver: () => boolean = () => false,
) {
  const waiting = [...items];
  const lane = async () => {
    while (waiting.length > 0 && !isOver()) await work(waiting.shift()!);
  };
  await Promise.all(Array.from({ length: lanes }, lane));
}
