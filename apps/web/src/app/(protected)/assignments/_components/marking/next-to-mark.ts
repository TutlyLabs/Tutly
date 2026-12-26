/** The next one without a mark, from here to the end and then from the top. */
export function nextToMark<T extends { id: string; isMarked: boolean }>(
  items: readonly T[],
  id: string,
) {
  const at = items.findIndex((item) => item.id === id);
  return [...items.slice(at + 1), ...items.slice(0, Math.max(0, at))].find(
    ({ isMarked }) => !isMarked,
  );
}
