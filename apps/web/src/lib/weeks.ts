import { folderTitle } from "@tutly/utils/titles";

export interface Week<T> {
  id: string;
  title: string;
  classes: T[];
}

/** Weeks by their newest class. Classes without one come as "Classes". */
export function toWeeks<
  T extends { folder: { id: string; title: string } | null },
>(classes: readonly T[]): Week<T>[] {
  const weeks = new Map<string, Week<T>>();
  for (const item of classes) {
    const id = item.folder?.id ?? "none";
    const week = weeks.get(id) ?? {
      id,
      title: item.folder ? folderTitle(item.folder.title) : "Classes",
      classes: [],
    };
    week.classes.push(item);
    weeks.set(id, week);
  }
  return [...weeks.values()];
}

/** "Week 18" after "Week 17", or nothing for weeks with other names. */
export function nextWeekTitle(weeks: readonly { title: string }[]) {
  const numbers = weeks.flatMap(({ title }) => {
    const [, number] = /^Week (\d+)$/.exec(folderTitle(title)) ?? [];
    return number ? [Number(number)] : [];
  });
  if (weeks.length > 0 && numbers.length === 0) return null;
  return `Week ${Math.max(0, ...numbers) + 1}`;
}

export const areWeeks = (weeks: readonly { title: string }[]) =>
  weeks.every(({ title }) => /^Week \d/.test(title));
