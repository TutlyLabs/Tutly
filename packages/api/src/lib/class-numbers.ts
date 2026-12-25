import { numberClasses } from "@tutly/utils/titles";

interface DatedClass {
  id: string;
  courseId: string | null;
  title: string;
}

/** The number of each class. Needs all classes of a course, the first first. */
export function classNumbers(classes: readonly DatedClass[]) {
  const courses = new Map<string | null, DatedClass[]>();
  for (const item of classes) {
    const course = courses.get(item.courseId);
    if (course) course.push(item);
    else courses.set(item.courseId, [item]);
  }
  return new Map(
    [...courses.values()].flatMap((course) => {
      const numbers = numberClasses(course.map(({ title }) => title));
      return course.map(({ id }, index) => [id, numbers[index] ?? null]);
    }),
  );
}
