import type { Db } from "@tutly/db";
import type { DayKey } from "@tutly/utils/engagement";
import { dayKeyOf, weekKeyOf } from "@tutly/utils/engagement";

import type { OwnClass } from "../../schemas/own-course";
import type { CourseWorkItem } from "../../schemas/planner";
import { nextOf, readClasses } from "./read";

/**
 * The class for today, or `null` when the week or the day has enough. A missed
 * week is no debt: every week begins at zero.
 */
export function classForToday(
  classes: readonly OwnClass[],
  perWeek: number,
  now: Date,
): string | null {
  const doneSince = (day: DayKey) =>
    classes.filter(({ doneAt }) => doneAt && dayKeyOf(doneAt) >= day).length;
  const hasEnough =
    doneSince(weekKeyOf(now)) >= perWeek ||
    doneSince(dayKeyOf(now)) >= Math.ceil(perWeek / 7);
  return hasEnough ? null : nextOf(classes);
}

/** Classes of own courses: the next ones, planned ones, and those done lately. */
export async function ownCourseWork(
  db: Db,
  userId: string,
  planned: ReadonlySet<string>,
  from: DayKey,
  now: Date,
): Promise<CourseWorkItem[]> {
  const plannedIds = [...planned].map((key) => key.replace(/^class:/, ""));
  const courses = await db.course.findMany({
    where: {
      createdById: userId,
      isPersonal: true,
      OR: [
        { perWeek: { not: null } },
        { classes: { some: { id: { in: plannedIds } } } },
      ],
    },
    select: { id: true, title: true, perWeek: true },
    orderBy: { createdAt: "asc" },
  });
  const items = await Promise.all(
    courses.map(async ({ perWeek, ...course }) => {
      const classes = await readClasses(db, userId, course.id);
      const today = perWeek && classForToday(classes, perWeek, now);
      return classes
        .map(
          (item): CourseWorkItem => ({
            key: `class:${item.id}`,
            kind: "WATCH",
            id: item.id,
            title: item.title,
            classNumber: item.number,
            course,
            isOwn: true,
            heldAt: null,
            endsAt: null,
            due: null,
            isNew: false,
            hasStarted: item.lastAt !== null,
            tests: null,
            doneAt: item.doneAt,
          }),
        )
        .filter(
          ({ key, id, doneAt }) =>
            planned.has(key) ||
            id === today ||
            (doneAt !== null && dayKeyOf(doneAt) >= from),
        );
    }),
  );
  return items.flat();
}
