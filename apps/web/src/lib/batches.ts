import { dayKeyOf } from "@tutly/utils/engagement";

interface Course {
  id: string;
  title: string;
}

export interface CourseGroup<T extends Course> {
  title: string;
  /** With what tells them apart: the batch, or the title of a single course. */
  courses: (T & { label: string })[];
}

const BATCH = /\s*[([]([^)\]]+)[)\]]\s*/;

/** "Web (Batch-1) 2026" is "Batch-1" of "Web 2026". */
function splitTitle(title: string) {
  const [part, batch] = BATCH.exec(title) ?? [];
  if (!part || !batch) return { base: title, batch: null };
  return { base: title.replace(part, " ").trim(), batch: batch.trim() };
}

/** Puts courses together that differ only in their batch. */
export function groupCourses<T extends Course>(courses: T[]): CourseGroup<T>[] {
  const groups = new Map<string, { course: T; batch: string | null }[]>();
  for (const course of courses) {
    const { base, batch } = splitTitle(course.title);
    groups.set(base, [...(groups.get(base) ?? []), { course, batch }]);
  }
  return [...groups].flatMap(([base, members]) => {
    const batches = new Set(members.map(({ batch }) => batch));
    if (members.length > 1 && batches.size === members.length) {
      return {
        title: base,
        courses: members
          .map(({ course, batch }) => ({ ...course, label: batch ?? base }))
          .sort((a, b) =>
            a.label.localeCompare(b.label, "en", { numeric: true }),
          ),
      };
    }
    return members.map(({ course }) => ({
      title: course.title,
      courses: [{ ...course, label: course.title }],
    }));
  });
}

interface HeldClass {
  courseId: string;
  number: number | null;
  heldAt: Date;
}

/** Latest day first. On the same day the number decides, then the batch. */
export function inTeachingOrder<T extends HeldClass>(
  classes: readonly T[],
  labels: ReadonlyMap<string, string>,
) {
  const labelOf = ({ courseId }: T) => labels.get(courseId) ?? "";
  return [...classes].sort(
    (a, b) =>
      dayKeyOf(b.heldAt).localeCompare(dayKeyOf(a.heldAt)) ||
      (b.number ?? 0) - (a.number ?? 0) ||
      labelOf(a).localeCompare(labelOf(b), "en", { numeric: true }),
  );
}
