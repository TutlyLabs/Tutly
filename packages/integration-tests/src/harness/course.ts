import type { Class, Prisma } from "@tutly/db";
import { db } from "@tutly/db";

import type { TestUser } from "./factories";
import { createClassroom, uid } from "./factories";

/** A Wednesday, noon in India. */
export const NOW = new Date("2026-12-16T12:00:00+05:30");
export const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;
export const ago = (ms: number) => new Date(NOW.getTime() - ms);
export const inFuture = (ms: number) => new Date(NOW.getTime() + ms);

export const DRIVE = "https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view";

export type VideoData = Partial<Prisma.VideoUncheckedCreateInput>;

export const addClass = (
  course: { id: string },
  createdAt: Date,
  data: Partial<Omit<Prisma.ClassCreateInput, "video" | "course">> = {},
  video: VideoData = {},
) =>
  db.class.create({
    data: {
      title: `Class ${uid()}`,
      createdAt,
      ...data,
      course: { connect: { id: course.id } },
      video: { create: { videoType: "DRIVE", videoLink: DRIVE, ...video } },
    },
  });

export const addLive = (
  course: { id: string },
  startTime: Date,
  data = {},
  video: VideoData = {},
) =>
  addClass(
    course,
    ago(30 * DAY),
    {
      classType: "LIVE",
      startTime,
      endTime: new Date(startTime.getTime() + 60 * MINUTE),
      meetingUrl: "https://meet.test/room",
      ...data,
    },
    { videoLink: null, ...video },
  );

export const attend = (
  user: TestUser,
  cls: Pick<Class, "id">,
  attended = true,
) =>
  db.attendance.create({
    data: { username: user.username, classId: cls.id, attended },
  });

export const joined = (user: TestUser, startDate: Date) =>
  db.enrolledUsers.updateMany({
    where: { username: user.username },
    data: { startDate },
  });

/** The room without the class and assignment that the factory adds. */
export async function createRoom() {
  const room = await createClassroom();
  await db.attachment.delete({ where: { id: room.assignment.id } });
  await db.class.delete({ where: { id: room.cls.id } });
  await db.course.update({
    where: { id: room.course.id },
    data: { startDate: ago(200 * DAY) },
  });
  await joined(room.student, ago(100 * DAY));
  await joined(room.classmate, ago(100 * DAY));
  return room;
}
