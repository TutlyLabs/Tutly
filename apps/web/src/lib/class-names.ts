import { numberInTitle } from "@tutly/utils/titles";

export interface NamedClass {
  id: string;
  courseId: string;
  number: number | null;
  title: string;
}

export const hasName = (title: string) => numberInTitle(title) === null;

/**
 * The classes that get a new name together: this one, and the one with the same
 * number in each of the other batches. A different name there stays.
 */
export function namedTogether<T extends NamedClass>(
  item: T,
  classes: readonly T[],
  otherBatches: readonly string[],
) {
  if (item.number === null) return [item];
  const twins = classes.filter(
    ({ courseId, number, title }) =>
      otherBatches.includes(courseId) &&
      number === item.number &&
      (!hasName(title) || title === item.title),
  );
  return [item, ...twins];
}
