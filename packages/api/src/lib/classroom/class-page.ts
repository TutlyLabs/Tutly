import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { LiveProvider } from "@tutly/db/browser";
import { dayKeyOf } from "@tutly/utils/engagement";

import type { ClassPage, Stage } from "../../schemas/classroom";
import type { ClassRow, Learner } from "./classes";
import { CLASS_COLUMNS, classesCtes, IS_MARKED, MARKED_CTE } from "./classes";
import { progressOf } from "./progress";
import { recordOf } from "./record";
import { endOf, stageOf } from "./stage";
import { abilitiesOf, playbackOf } from "./video";

interface PageRow extends ClassRow {
  courseTitle: string;
  total: number;
  videoId: string;
  meetingUrl: string | null;
  folderTitle: string | null;
  instructorUsername: string;
  instructorName: string;
  instructorImage: string | null;
  liveProvider: LiveProvider | null;
  meetingId: string | null;
  meetingPasscode: string | null;
  thumbnailUrl: string | null;
  captionsUrl: string | null;
  duration: number | null;
  preparing: number;
  positionSec: number | null;
  durationSec: number | null;
  watchedRanges: unknown;
  lastAt: Date | null;
  attendedDuration: number | null;
  previousId: string | null;
  previousTitle: string | null;
  previousHeldAt: Date | null;
  nextId: string | null;
  nextTitle: string | null;
  nextHeldAt: Date | null;
  liveId: string | null;
  liveTitle: string | null;
  liveStart: Date | null;
}

async function pageRow(
  db: Db,
  learner: Learner,
  courseId: string,
  classId: string,
  now: Date,
) {
  const [row] = await db.$queryRaw<PageRow[]>`
    with ${classesCtes(learner, [courseId], now)}, ${MARKED_CTE}, around as (
      select *,
        lag(id) over later as "previousId", lag(title) over later
          as "previousTitle", lag("heldAt") over later as "previousHeldAt",
        lead(id) over later as "nextId", lead(title) over later as "nextTitle",
        lead("heldAt") over later as "nextHeldAt",
        (count(*) over ())::int as total
      from placed window later as (order by number)
    )
    select ${CLASS_COLUMNS}, ${IS_MARKED} as "isMarked", c.total,
      c."meetingUrl", c."videoId", c."thumbnailUrl", c.duration,
      c."positionSec", c."durationSec", c."watchedRanges", c."lastAt",
      c."attendedDuration",
      c."previousId", c."previousTitle", c."previousHeldAt", c."nextId",
      c."nextTitle", c."nextHeldAt",
      course.title as "courseTitle", f.title as "folderTitle",
      i.username as "instructorUsername", i.name as "instructorName",
      i.image as "instructorImage", k."liveProvider", k."meetingId",
      k."meetingPasscode", v."captionsUrl", v.progress as preparing,
      other.id as "liveId", other.title as "liveTitle",
      other."startTime" as "liveStart"
    from around c
    join "Class" k on k.id = c.id
    join "Video" v on v.id = c."videoId"
    join "Course" course on course.id = c."courseId"
    join "User" i on i.id = course."createdById"
    left join "Folder" f on f.id = c."folderId"
    left join lateral (
      select o.id, o.title, o."startTime" from placed o
      where o.id <> c.id and o.type = 'LIVE' and o."startTime" <= ${now}
        and coalesce(o."endTime", o."startTime" + interval '2 hours') > ${now}
      order by o."startTime" desc limit 1
    ) other on true
    where c.id = ${classId}`;
  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Class not found" });
  }
  return row;
}

const WITHOUT_VIDEO: readonly Stage[] = [
  "UPCOMING",
  "LIVE",
  "ENDED_WITHOUT_RECORDING",
  "NO_VIDEO",
];

function videoOf(row: PageRow, stage: Stage): ClassPage["video"] {
  if (WITHOUT_VIDEO.includes(stage)) return null;
  const playback = playbackOf(row);
  return {
    id: row.videoId,
    type: row.videoType,
    status: row.status,
    src: playback?.src ?? null,
    embedId: playback?.embedId ?? null,
    openUrl: playback?.openUrl ?? null,
    thumbnailUrl: row.thumbnailUrl,
    captionsUrl: row.captionsUrl,
    durationSec: row.duration,
    can: abilitiesOf(row),
    preparingPercent: stage === "PROCESSING" ? row.preparing : null,
  };
}

const neighbour = (
  id: string | null,
  title: string | null,
  heldAt: Date | null,
) => (id && title && heldAt ? { id, title, day: dayKeyOf(heldAt) } : null);

/** Notes, attendance and progress are the learner's own. */
export async function classPage(
  db: Db,
  learner: Learner,
  { courseId, classId }: { courseId: string; classId: string },
  now = new Date(),
): Promise<ClassPage> {
  const own = {
    userId_objectId: { userId: learner.id, objectId: classId },
  };
  const [row, note, bookmark] = await Promise.all([
    pageRow(db, learner, courseId, classId, now),
    db.notes.findUnique({
      where: own,
      select: {
        description: true,
        descriptionJson: true,
        tags: true,
        updatedAt: true,
      },
    }),
    db.bookMarks.findUnique({ where: own, select: { id: true } }),
  ]);

  const stage = stageOf(row, row, now);
  const isBeforeEnd = stage === "UPCOMING" || stage === "LIVE";
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    stage,
    day: dayKeyOf(row.heldAt),
    startsAt: row.startTime,
    endsAt: endOf(row),
    course: { id: courseId, title: row.courseTitle },
    instructor: {
      username: row.instructorUsername,
      name: row.instructorName,
      image: row.instructorImage,
    },
    place: {
      number: row.number,
      total: row.total,
      folder:
        row.folderId && row.folderTitle
          ? { id: row.folderId, title: row.folderTitle }
          : null,
    },
    previous: neighbour(row.previousId, row.previousTitle, row.previousHeldAt),
    next: neighbour(row.nextId, row.nextTitle, row.nextHeldAt),
    liveNow:
      row.liveId && row.liveTitle && row.liveStart
        ? { id: row.liveId, title: row.liveTitle, startsAt: row.liveStart }
        : null,
    meeting:
      row.type === "LIVE" && (isBeforeEnd || !row.startTime)
        ? {
            provider: row.liveProvider,
            url: row.meetingUrl,
            meetingId: row.meetingId,
            passcode: row.meetingPasscode,
          }
        : null,
    video: videoOf(row, stage),
    record: recordOf(row),
    progress: progressOf(row),
    attendance: {
      state: attendanceState(row),
      minutes: row.attendedDuration,
    },
    note: note && {
      text: note.description,
      json: note.descriptionJson,
      tags: note.tags,
      updatedAt: note.updatedAt,
    },
    isBookmarked: bookmark !== null,
  };
}

function attendanceState(row: ClassRow): ClassPage["attendance"]["state"] {
  if (row.attended) return "PRESENT";
  return row.isMarked ? "ABSENT" : "NOT_MARKED";
}
