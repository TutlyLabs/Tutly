import type { ClassType, VideoStatus, VideoType } from "@tutly/db/browser";
import type { DayKey } from "@tutly/utils/engagement";
import { Prisma } from "@tutly/db/client";
import { addDays, dayKeyOf, startOfDay } from "@tutly/utils/engagement";

export interface Learner {
  id: string;
  username: string;
}

/** For this long a class counts as new, and so does a student. */
export const NEW_DAYS = 14;

export const newSince = (day: DayKey) => startOfDay(addDays(day, -NEW_DAYS));

export interface ClassRow {
  id: string;
  title: string;
  folderId: string | null;
  type: ClassType;
  startTime: Date | null;
  endTime: Date | null;
  heldAt: Date;
  number: number;
  videoType: VideoType;
  videoLink: string | null;
  status: VideoStatus;
  hlsPlaylistUrl: string | null;
  openedAt: Date | null;
  doneAt: Date | null;
  attended: boolean | null;
  isMarked: boolean;
  isNext: boolean;
}

/**
 * `mine`: the classes of `courseIds` in order, each with the learner's record.
 * `started` is any sign that they were there: attended, opened or worked on.
 *
 * `placed` adds `isNext`, the one rule for "the next class for me": the first
 * one that can be watched after the last one started. Without any start it is
 * the first class for someone who has just joined, and the newest for others.
 */
export function classesCtes(
  learner: Learner,
  courseIds: readonly string[],
  now: Date,
) {
  const joinedLately = newSince(dayKeyOf(now));
  return Prisma.sql`
    worked as (
      select distinct a."classId"
      from "EnrolledUsers" e
      join submission s on s."enrolledUserId" = e.id
      join "Attachment" a on a.id = s."attachmentId"
      where e.username = ${learner.username} and a."classId" is not null
    ), mine as (
      select k.id, k.title, k."courseId", k."folderId",
        k."classType" as type, k."startTime", k."endTime", k."meetingUrl",
        coalesce(k."startTime", k."createdAt") as "heldAt",
        v.id as "videoId", v."videoType", v."videoLink", v.status,
        v."hlsPlaylistUrl", v."thumbnailUrl", v.duration,
        p."positionSec", p."durationSec", p."watchedRanges",
        p."createdAt" as "openedAt",
        p."updatedAt" as "lastAt", p."completedAt" as "doneAt",
        r.attended, r."attendedDuration",
        p.id is not null or r.attended is true or w."classId" is not null
          as started,
        case
          when k."classType" = 'LIVE' and coalesce(
            k."endTime", k."startTime" + interval '2 hours'
          ) > ${now} then false
          when v."videoType" = 'HLS'
            then v.status = 'READY' and v."hlsPlaylistUrl" is not null
          when v."videoType" = 'ZOOM' then v."videoLink" ~* '/rec(ording)?/'
          else v."videoLink" ~* '(https?://|youtu|drive[.]google)'
        end as "canWatch",
        (row_number() over (
          partition by k."courseId"
          order by coalesce(k."startTime", k."createdAt"), k.id
        ))::int as number
      from "Class" k
      join "Video" v on v.id = k."videoId"
      left join "VideoProgress" p
        on p."videoId" = k."videoId" and p."userId" = ${learner.id}
      left join "Attendance" r
        on r."classId" = k.id and r.username = ${learner.username}
      left join worked w on w."classId" = k.id
      where k."courseId" = any(${courseIds}::text[])
    ), joined as (
      select "courseId", min("startDate") >= ${joinedLately} as "isNew"
      from "EnrolledUsers"
      where username = ${learner.username}
        and "courseId" = any(${courseIds}::text[])
      group by "courseId"
      union all
      -- Nobody is late in an own course: it begins with its first class.
      select id, true from "Course"
      where "isPersonal" and id = any(${courseIds}::text[])
    ), reached as (
      select m.*,
        coalesce(m."canWatch" and not m.started
          and m.number > coalesce(l.number, 0), false) as "isAhead",
        case when l.number is null and not coalesce(j."isNew", false)
          then -m.number else m.number end as turn
      from mine m
      left join (
        select "courseId", max(number) as number from mine
        where started group by "courseId"
      ) l using ("courseId")
      left join joined j using ("courseId")
    ), placed as (
      select *, "isAhead" and row_number() over (
          partition by "courseId", "isAhead" order by turn
        ) = 1 as "isNext"
      from reached
    )`;
}

export const CLASS_COLUMNS = Prisma.sql`
  c.id, c.title, c."folderId", c.type, c."startTime", c."endTime", c."heldAt",
  c.number, c."videoType", c."videoLink", c.status, c."hlsPlaylistUrl",
  c."openedAt", c."doneAt", c.attended, c."isNext"`;

/** Classes whose attendance was taken, even if nobody stayed long enough. */
export const MARKED_CTE = Prisma.sql`
  marked as (
    select k.id as "classId" from mine k
    where exists (select 1 from "Attendance" a where a."classId" = k.id)
  )`;
export const IS_MARKED = Prisma.sql`c.id in (select "classId" from marked)`;
