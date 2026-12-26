import type { Db } from "@tutly/db";

import type { SharedCourse } from "../../schemas/own-course";
import { playbackOf } from "../classroom/video";
import { firstNameOf, keepNewKey } from "../share-key";
import { notFound, ownCourse } from "./owner";
import { IN_ORDER } from "./read";
import { createOwnCourse } from "./write";

/** The link of a course. It stays the same until sharing is switched off. */
export async function shareCourse(db: Db, userId: string, courseId: string) {
  const { title, shareKey } = await ownCourse(db, userId, courseId);
  if (shareKey) return { key: shareKey };
  const key = await keepNewKey(title, (next) =>
    db.course.update({ where: { id: courseId }, data: { shareKey: next } }),
  );
  return { key };
}

export async function stopSharingCourse(
  db: Db,
  userId: string,
  courseId: string,
) {
  await db.course.updateMany({
    where: { id: courseId, createdById: userId, isPersonal: true },
    data: { shareKey: null },
  });
}

async function behind(db: Db, key: string) {
  const course = await db.course.findUnique({
    where: { shareKey: key, isPersonal: true },
    select: {
      title: true,
      madeBy: true,
      perWeek: true,
      createdBy: { select: { name: true, disabledAt: true } },
      classes: {
        orderBy: IN_ORDER,
        select: {
          title: true,
          video: {
            select: {
              videoType: true,
              videoLink: true,
              status: true,
              hlsPlaylistUrl: true,
              duration: true,
            },
          },
        },
      },
    },
  });
  if (!course || course.createdBy.disabledAt) throw notFound();
  return course;
}

/** What a visitor sees: the classes at zero and a first name. */
export async function sharedCourse(db: Db, key: string): Promise<SharedCourse> {
  const { createdBy, classes, ...course } = await behind(db, key);
  return {
    ...course,
    sharedBy: firstNameOf(createdBy.name),
    classes: classes.map(({ title, video }) => ({
      title,
      lengthSec: video.duration,
      src: playbackOf(video)?.src ?? null,
    })),
  };
}

/** The same classes at zero. Later changes do not reach the copy. */
export async function takeCourse(
  db: Db,
  userId: string,
  { key, ...own }: { key: string; perWeek: number | null; id?: string },
) {
  const { title, madeBy, classes } = await behind(db, key);
  return createOwnCourse(db, userId, {
    ...own,
    title,
    madeBy,
    classes: classes.map(({ title: name, video }) => ({
      title: name,
      link: video.videoLink ?? "",
      lengthSec: video.duration,
    })),
  });
}
