import { dayKeyOf } from "../engagement/days";

export interface ClassTime {
  id: string;
  heldAt: Date;
  /** Only live classes have a time of day; the others have a date. */
  hasTime: boolean;
}

const NEAR_MS = 90 * 60_000;

/**
 * The class that a report belongs to, by when the meeting began. Without a
 * `classId` staff choose, from `options` if any class was held on that day.
 */
export function findClass(
  start: Date,
  classes: readonly ClassTime[],
): { classId: string | null; options: string[] } {
  const day = dayKeyOf(start);
  const sameDay = classes.filter(({ heldAt }) => dayKeyOf(heldAt) === day);
  const near = sameDay.filter(
    ({ hasTime, heldAt }) =>
      hasTime && Math.abs(heldAt.getTime() - start.getTime()) <= NEAR_MS,
  );
  const untimed = sameDay.filter(({ hasTime }) => !hasTime);
  const fits = near.length > 0 ? near : untimed;
  const isCertain =
    fits.length === 1 && (near.length === 1 || sameDay.length === 1);
  return {
    classId: isCertain ? fits[0]!.id : null,
    options: sameDay.map(({ id }) => id),
  };
}
