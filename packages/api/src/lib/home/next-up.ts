const SHOWN = 3;
const WEEK_MS = 7 * 24 * 60 * 60_000;

interface OwnClass {
  id: string;
  date: Date;
  live: boolean;
  hasVideo: boolean;
  isOpened: boolean;
  attended: boolean;
  /** Attendance was taken while the student was in the course. */
  counts: boolean;
}

/**
 * What to watch next, from the past classes, the newest first: the newest one
 * while it is new, then missed ones with a recording, then the newest ones. A
 * running class is always first. Somebody new starts at the first class.
 */
export function watchNext<T extends OwnClass>(
  classes: readonly T[],
  isNew: boolean,
  now: Date,
) {
  const [newest] = classes;
  if (isNew) {
    const start = classes.filter(({ live }) => !live).slice(-SHOWN);
    return [...classes.filter(({ live }) => live), ...start.reverse()]
      .slice(0, SHOWN)
      .map((item) => ({ ...item, tag: null }));
  }
  const isUnseen = (item: T) => !item.isOpened && !item.attended;
  const isRecent = (item: T) => now.getTime() - item.date.getTime() <= WEEK_MS;
  const tagOf = (item: T) => {
    if (!isUnseen(item)) return null;
    if (item === newest && isRecent(item)) return "NEW" as const;
    return item.counts && item.hasVideo ? ("MISSED" as const) : null;
  };
  const tagged = classes.map((item) => ({ ...item, tag: tagOf(item) }));
  const rankOf = ({ live, tag }: (typeof tagged)[number]) =>
    live ? 0 : tag === "NEW" ? 1 : tag === "MISSED" ? 2 : 3;
  return tagged.sort((a, b) => rankOf(a) - rankOf(b)).slice(0, SHOWN);
}

interface OpenWork {
  dueDate: Date | null;
  /** The day of its class, or the day it was added. */
  givenAt: Date;
}

/** A due date ahead comes first, then the work of the newest class. */
export function inOrderToDo<T extends OpenWork>(work: readonly T[], now: Date) {
  const dueOf = ({ dueDate }: T) =>
    dueDate && dueDate >= now ? dueDate.getTime() : Infinity;
  return [...work].sort((a, b) => {
    const [dueA, dueB] = [dueOf(a), dueOf(b)];
    return dueA === dueB
      ? b.givenAt.getTime() - a.givenAt.getTime()
      : dueA - dueB;
  });
}

export const nextToDo = <T extends OpenWork>(work: readonly T[], now: Date) =>
  inOrderToDo(work, now).slice(0, SHOWN);
