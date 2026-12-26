/**
 * Roll numbers of one college usually have the same length and go on with
 * letters after 99: 0598, 0599, 05A0. Then plain text order is right. Numbers
 * of different length need their value: 2 before 10.
 */
export function inRollOrder<T>(
  list: readonly T[],
  rollOf: (item: T) => string,
) {
  const rolls = list.map((item) => rollOf(item).trim().toUpperCase());
  const isEven = rolls.every((roll) => roll.length === rolls[0]?.length);
  const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const byNumber = (a: string, b: string) =>
    a.localeCompare(b, "en", { numeric: true });
  const compare = isEven ? byText : byNumber;
  return list
    .map((item, index) => ({ item, roll: rolls[index]!, index }))
    .sort((a, b) => compare(a.roll, b.roll) || a.index - b.index)
    .map(({ item }) => item);
}
