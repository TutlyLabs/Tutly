import type { Db } from "@tutly/db";
import type { VideoStatus, VideoType } from "@tutly/db/browser";

import { classNumbers } from "./class-numbers";
import { hasRecording } from "./recording";

interface ClassRow {
  id: string;
  courseId: string;
  title: string;
  heldAt: Date;
  classType: string;
  meetingUrl: string | null;
  folderId: string | null;
  folderTitle: string | null;
  videoType: VideoType;
  videoLink: string | null;
  hlsPlaylistUrl: string | null;
  status: VideoStatus;
  hasAttendance: boolean;
  hasAssignment: boolean;
}

/** All classes of the courses, the latest first, and what each one has. */
export async function taughtClasses(db: Db, courseIds: string[]) {
  const rows = await db.$queryRaw<ClassRow[]>`
    select k.id, k."courseId", k.title, k."classType", k."meetingUrl",
      coalesce(k."startTime", k."createdAt") as "heldAt",
      f.id as "folderId", f.title as "folderTitle",
      v."videoType", v."videoLink", v."hlsPlaylistUrl", v.status,
      exists (select 1 from "Attendance" r where r."classId" = k.id)
        as "hasAttendance",
      exists (
        select 1 from "Attachment" a
        where a."classId" = k.id and a."attachmentType" = 'ASSIGNMENT'
      ) as "hasAssignment"
    from "Class" k join "Video" v on v.id = k."videoId"
    left join "Folder" f on f.id = k."folderId"
    where k."courseId" = any(${courseIds}::text[])
    order by "heldAt" desc, k.id desc`;
  const numbers = classNumbers([...rows].reverse());
  return rows.map((row) => ({
    id: row.id,
    courseId: row.courseId,
    number: numbers.get(row.id) ?? null,
    title: row.title,
    heldAt: row.heldAt,
    isLive: row.classType === "LIVE",
    folder:
      row.folderId === null
        ? null
        : { id: row.folderId, title: row.folderTitle ?? "" },
    hasRecording: hasRecording(row, row),
    hasAttendance: row.hasAttendance,
    hasAssignment: row.hasAssignment,
  }));
}
