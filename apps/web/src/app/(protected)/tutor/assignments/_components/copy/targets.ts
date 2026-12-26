import type { CourseGroup } from "@/lib/batches";

interface Course {
  id: string;
  title: string;
}

/** Most courses the server copies into at once. */
const MOST = 5;

export interface Target {
  courseIds: string[];
  label: string;
}

/** Where to copy to: a course, one batch, or all batches of a course. */
export function targetsOf<T extends Course>(
  groups: readonly CourseGroup<T>[],
  fromId: string,
): Target[] {
  return groups.flatMap(({ courses }) => {
    const others = courses.filter(({ id }) => id !== fromId);
    const isBatch = courses.length > 1;
    const single = others.map(({ id, title, label }) => ({
      courseIds: [id],
      label: isBatch && groups.length === 1 ? label : title,
    }));
    if (single.length < 2 || single.length > MOST) return single;
    return [
      ...single,
      {
        courseIds: others.map(({ id }) => id),
        label: single.length === 2 ? "Both batches" : "All batches",
      },
    ];
  });
}

export const keyOf = (courseIds: readonly string[]) => courseIds.join(" ");
