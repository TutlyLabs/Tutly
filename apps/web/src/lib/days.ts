import { dayKeyOf } from "@tutly/utils/engagement";

/** Puts things of the same day in India together, in the order they come. */
export function byDay<T>(items: readonly T[], dateOf: (item: T) => Date) {
  const days = new Map<string, { day: Date; items: T[] }>();
  for (const item of items) {
    const day = dateOf(item);
    const key = dayKeyOf(day);
    const known = days.get(key);
    if (known) known.items.push(item);
    else days.set(key, { day, items: [item] });
  }
  return [...days.values()];
}
