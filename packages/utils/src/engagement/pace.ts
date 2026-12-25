export const PACES = [3, 4, 5] as const;
export type Pace = (typeof PACES)[number];
export const DEFAULT_PACE: Pace = 3;

export function isActiveDay(day: { kinds: readonly unknown[] }): boolean {
  return day.kinds.length > 0;
}

/**
 * Active days needed in a week with `openDays` days that are not protected.
 * With none open the week is skipped, so check that before the target.
 */
export function weekTarget(pace: number, openDays: number): number {
  return Math.floor((pace * openDays) / 7);
}
