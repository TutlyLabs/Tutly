import type { Db } from "@tutly/db";

import type { AuthedUser } from "./authorization";
import { readableCourses } from "./authorization";
import { numbersIn } from "./class-numbers";

interface Saved {
  category: string;
  objectId: string;
}

/** What a note or a bookmark belongs to. */
export interface SavedPlace {
  title: string;
  /** Of the class. */
  number: number | null;
  classId: string | null;
  course: { id: string; title: string };
}

const MAX_TITLE = 160;
const COURSE = { select: { id: true, title: true } } as const;

/**
 * The places by `objectId`. Anybody can save any id, so a place is only named
 * when the user can read its course.
 */
export async function placesOf(
  db: Db,
  user: AuthedUser,
  saved: readonly Saved[],
): Promise<Map<string, SavedPlace>> {
  const ids = (category: string) => ({
    in: saved.flatMap((one) =>
      one.category === category ? [one.objectId] : [],
    ),
  });
  const course = readableCourses(user);
  const [classes, assignments, questions] = await Promise.all([
    db.class.findMany({
      where: { id: ids("CLASS"), course },
      select: { id: true, title: true, course: COURSE },
    }),
    db.attachment.findMany({
      where: { id: ids("ASSIGNMENT"), OR: [{ course }, { class: { course } }] },
      select: {
        id: true,
        title: true,
        classId: true,
        course: COURSE,
        class: { select: { course: COURSE } },
      },
    }),
    db.doubt.findMany({
      where: { id: ids("DOUBT"), course },
      select: {
        id: true,
        title: true,
        description: true,
        classId: true,
        course: COURSE,
      },
    }),
  ]);
  const found = [
    ...classes.map((one) => ({ ...one, classId: one.id })),
    ...assignments.map(({ class: cls, ...one }) => ({
      ...one,
      course: cls?.course ?? one.course,
    })),
    ...questions.map(({ description, ...one }) => ({
      ...one,
      title: one.title ?? description?.slice(0, MAX_TITLE) ?? "",
    })),
  ];
  const numbers = await numbersIn(db, [
    ...new Set(found.flatMap((one) => one.course?.id ?? [])),
  ]);
  return new Map(
    found.flatMap(({ id, title, classId, course: of }) =>
      of
        ? [
            [
              id,
              {
                title,
                number: (classId ? numbers.get(classId) : null) ?? null,
                classId,
                course: of,
              },
            ] as const,
          ]
        : [],
    ),
  );
}
