import type { Db } from "@tutly/db";

import type {
  OwnClass,
  OwnCoursePage,
  OwnCourseRow,
} from "../../schemas/own-course";
import { progressOf } from "../classroom/progress";
import { ownCourse } from "./owner";

const NOTES_SHOWN = 3;
const NOTE_LENGTH = 200;

export const IN_ORDER = [{ createdAt: "asc" as const }, { id: "asc" as const }];

/** The courses somebody has made, the one used last first. */
export const ownCourses = (db: Db, userId: string) =>
  db.$queryRaw<OwnCourseRow[]>`
    select c.id, c.title, c."madeBy", c."perWeek",
      count(k.id)::int as total, count(p."completedAt")::int as done,
      max(p."updatedAt") as "lastAt"
    from "Course" c
    left join "Class" k on k."courseId" = c.id
    left join "VideoProgress" p
      on p."videoId" = k."videoId" and p."userId" = ${userId}
    where c."createdById" = ${userId} and c."isPersonal"
    group by c.id
    order by coalesce(max(p."updatedAt"), c."createdAt") desc, c.id`;

/** The one that was begun, or the first one after the last that was opened. */
export function nextOf(
  classes: readonly Pick<OwnClass, "id" | "doneAt" | "lastAt">[],
): string | null {
  const last = classes.reduce(
    (latest, { lastAt }, index) =>
      lastAt && lastAt > (classes[latest]?.lastAt ?? new Date(0))
        ? index
        : latest,
    -1,
  );
  const open = classes.filter(({ doneAt }) => !doneAt);
  const from = classes.slice(Math.max(last, 0)).find(({ doneAt }) => !doneAt);
  return (from ?? open[0])?.id ?? null;
}

export async function readClasses(
  db: Db,
  userId: string,
  courseId: string,
): Promise<OwnClass[]> {
  const rows = await db.class.findMany({
    where: { courseId },
    orderBy: IN_ORDER,
    select: {
      id: true,
      title: true,
      video: {
        select: {
          videoType: true,
          videoLink: true,
          status: true,
          hlsPlaylistUrl: true,
          duration: true,
          progressEntries: { where: { userId }, take: 1 },
        },
      },
    },
  });
  return rows.map(({ id, title, video: { progressEntries, ...video } }, at) => {
    const [row] = progressEntries;
    const { doneAt, lastAt, resumeAtSec, percent } = progressOf({
      ...video,
      openedAt: row?.createdAt ?? null,
      lastAt: row?.updatedAt ?? null,
      doneAt: row?.completedAt ?? null,
      positionSec: row?.positionSec ?? null,
      durationSec: row?.durationSec ?? null,
      watchedRanges: row?.watchedRanges ?? null,
    });
    return {
      id,
      number: at + 1,
      title,
      lengthSec: video.duration ?? row?.durationSec ?? null,
      doneAt,
      lastAt,
      resumeAtSec,
      percent,
    };
  });
}

export async function ownCoursePage(
  db: Db,
  userId: string,
  courseId: string,
): Promise<OwnCoursePage> {
  const [{ shareKey, ...course }, classes] = await Promise.all([
    ownCourse(db, userId, courseId),
    readClasses(db, userId, courseId),
  ]);
  const numberOf = new Map(classes.map(({ id, number }) => [id, number]));
  const notes = await db.notes.findMany({
    where: { userId, objectId: { in: [...numberOf.keys()] } },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    select: { objectId: true, description: true },
  });
  return {
    ...course,
    isShared: shareKey !== null,
    classes,
    nextClassId: nextOf(classes),
    notes: notes
      .flatMap(({ objectId, description }) => {
        const text = description?.trim().slice(0, NOTE_LENGTH);
        const number = numberOf.get(objectId);
        return text && number ? [{ classId: objectId, number, text }] : [];
      })
      .slice(0, NOTES_SHOWN),
  };
}
