import type { Db } from "@tutly/db";
import { dayKeyOf } from "@tutly/utils/engagement";

import type { ClassMap } from "../../schemas/classroom";
import type { ClassRow, Learner } from "./classes";
import { CLASS_COLUMNS, classesCtes, IS_MARKED, MARKED_CTE } from "./classes";
import { recordOf } from "./record";
import { endOf, stageOf } from "./stage";

const MAX_CLASSES = 500;

/** Every class of a course in order, with the learner's own record. */
export async function classMap(
  db: Db,
  learner: Learner,
  courseId: string,
  now = new Date(),
): Promise<ClassMap> {
  const [course, rows] = await Promise.all([
    db.course.findUniqueOrThrow({
      where: { id: courseId },
      select: { id: true, title: true },
    }),
    db.$queryRaw<Array<ClassRow & { folderTitle: string | null }>>`
      with ${classesCtes(learner, [courseId], now)}, ${MARKED_CTE}
      select ${CLASS_COLUMNS}, ${IS_MARKED} as "isMarked",
        f.title as "folderTitle"
      from placed c left join "Folder" f on f.id = c."folderId"
      order by c.number limit ${MAX_CLASSES}`,
  ]);
  return {
    course,
    classes: rows.map((row) => ({
      id: row.id,
      number: row.number,
      title: row.title,
      folder:
        row.folderId && row.folderTitle
          ? { id: row.folderId, title: row.folderTitle }
          : null,
      day: dayKeyOf(row.heldAt),
      type: row.type,
      stage: stageOf(row, row, now),
      startsAt: row.startTime,
      endsAt: endOf(row),
      record: recordOf(row),
    })),
    nextClassId: rows.find((row) => row.isNext)?.id ?? null,
  };
}
