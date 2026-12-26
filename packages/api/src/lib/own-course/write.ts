import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { VideoType } from "@tutly/db/browser";
import { Prisma } from "@tutly/db/client";
import { recogniseLink } from "@tutly/utils/video-link";

import type { NewOwnCourse, OwnCourseChange } from "../../schemas/own-course";
import type { Transaction } from "../idempotency";
import { OWN_COURSE_LIMITS } from "../../schemas/own-course";
import { withLock } from "../idempotency";
import { ownCourse } from "./owner";
import { IN_ORDER } from "./read";

interface NewClass {
  title: string;
  link: string;
  lengthSec?: number | null;
}

/** Classes stand in the order of `createdAt`, as in every course. */
const placeOf = (now: Date, index: number) => new Date(now.getTime() + index);

function videoOf(link: string): { videoType: VideoType; videoLink: string } {
  const found = recogniseLink(link);
  if (found?.kind !== "YOUTUBE" && found?.kind !== "DRIVE") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `This is not a video from YouTube or Drive: ${link.slice(0, 100)}`,
    });
  }
  return { videoType: found.kind, videoLink: found.url };
}

async function addClasses(
  tx: Transaction,
  courseId: string,
  classes: readonly (NewClass & { createdAt: Date })[],
) {
  const rows = classes.map(({ link, lengthSec, title, createdAt }) => ({
    video: { id: randomUUID(), ...videoOf(link), duration: lengthSec },
    row: { title, createdAt, courseId },
  }));
  await tx.video.createMany({ data: rows.map(({ video }) => video) });
  await tx.class.createMany({
    data: rows.map(({ row, video }) => ({ ...row, videoId: video.id })),
  });
}

/** With the id of an earlier attempt it is not made a second time. */
export function createOwnCourse(
  db: Db,
  userId: string,
  {
    id = randomUUID(),
    classes,
    ...fields
  }: Omit<NewOwnCourse, "classes"> & { id?: string; classes: NewClass[] },
  now = new Date(),
): Promise<{ id: string }> {
  return withLock(db, ["own-courses", userId], async (tx) => {
    const mine = { createdById: userId, isPersonal: true };
    if (await tx.course.count({ where: { ...mine, id } })) return { id };
    const count = await tx.course.count({ where: mine });
    if (count >= OWN_COURSE_LIMITS.courses) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: `You have ${count} own courses. Remove one that you no longer need`,
      });
    }
    await tx.course.create({ data: { id, ...mine, ...fields } });
    await addClasses(
      tx,
      id,
      classes.map((item, index) => ({
        ...item,
        createdAt: placeOf(now, index),
      })),
    );
    return { id };
  });
}

/** The notes, bookmarks and progress of a class go with it. */
async function removeClasses(
  tx: Transaction,
  userId: string,
  classes: readonly { id: string; videoId: string }[],
) {
  const ids = classes.map(({ id }) => id);
  const own = { userId, objectId: { in: ids } };
  await tx.notes.deleteMany({ where: own });
  await tx.bookMarks.deleteMany({ where: own });
  await tx.class.deleteMany({ where: { id: { in: ids } } });
  await tx.video.deleteMany({
    where: { id: { in: classes.map(({ videoId }) => videoId) } },
  });
}

const classesOf = (tx: Transaction, courseId: string) =>
  tx.class.findMany({
    where: { courseId },
    orderBy: IN_ORDER,
    select: { id: true, title: true, videoId: true },
  });

export function changeOwnCourse(
  db: Db,
  userId: string,
  { courseId, classes, ...fields }: OwnCourseChange,
  now = new Date(),
): Promise<void> {
  return withLock(db, ["own-course", courseId], async (tx) => {
    await ownCourse(tx, userId, courseId);
    await tx.course.update({ where: { id: courseId }, data: fields });
    if (!classes) return;

    const placed = classes.map((item, index) => ({
      ...item,
      createdAt: placeOf(now, index),
    }));
    const kept = placed.flatMap((item) => ("id" in item ? [item] : []));
    const added = placed.flatMap((item) => ("link" in item ? [item] : []));
    const stored = await classesOf(tx, courseId);
    const keptIds = new Set(kept.map(({ id }) => id));
    const storedIds = new Set(stored.map(({ id }) => id));
    // Another device may have removed one; it does not come back.
    const present = kept.filter(({ id }) => storedIds.has(id));

    await removeClasses(
      tx,
      userId,
      stored.filter(({ id }) => !keptIds.has(id)),
    );
    if (present.length > 0) {
      await tx.$executeRaw`
        update "Class" k set title = v.title, "createdAt" = v.at::timestamp
        from (values ${Prisma.join(
          present.map(
            ({ id, title, createdAt }) =>
              Prisma.sql`(${id}, ${title}, ${createdAt.toISOString()})`,
          ),
        )}) as v (id, title, at)
        where k.id = v.id and k."courseId" = ${courseId}`;
    }
    await addClasses(tx, courseId, added);
  });
}

async function removeCourse(tx: Transaction, userId: string, id: string) {
  await removeClasses(tx, userId, await classesOf(tx, id));
  await tx.course.delete({ where: { id } });
}

export function deleteOwnCourse(db: Db, userId: string, courseId: string) {
  return withLock(db, ["own-course", courseId], async (tx) => {
    await ownCourse(tx, userId, courseId);
    await removeCourse(tx, userId, courseId);
  });
}

/** Before the account itself goes. */
export async function deleteOwnCourses(tx: Transaction, userId: string) {
  const courses = await tx.course.findMany({
    where: { createdById: userId, isPersonal: true },
    select: { id: true },
  });
  for (const { id } of courses) await removeCourse(tx, userId, id);
}
