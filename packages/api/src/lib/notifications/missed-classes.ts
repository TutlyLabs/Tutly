import type { Transaction } from "../idempotency";
import type { Item } from "./events";
import { IS_EARLY } from "../attendance-history";

/** Reports are often added late, but nobody wants to hear about last month. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1_000;

/**
 * Who was away, as the attendance page counts it, and has not been told yet. A
 * name that nobody has placed may be a student who was there, so a class waits
 * until there is none left.
 */
export function loadMissedClasses(
  tx: Transaction,
  ids: readonly string[],
  courseId: string,
): Promise<Item[]> {
  const since = new Date(Date.now() - MAX_AGE_MS);
  return tx.$queryRaw<Item[]>`
    with classes as (
      select k.id, k.title,
        coalesce(k."startTime", k."createdAt") as "heldAt",
        coalesce(jsonb_array_length(k."attendanceReport"->'open'), 0) = 0
          as ready
      from "Class" k
      where k.id = any(${[...ids]}::text[]) and k."courseId" = ${courseId}
        and coalesce(k."startTime", k."createdAt") >= ${since}
        and exists (select 1 from "Attendance" a where a."classId" = k.id)
    ), people as (
      select u.id, u.username, min(e."startDate") as "joinedAt"
      from "EnrolledUsers" e
      join "User" u on u.username = e.username and u.role = 'STUDENT'
      where e."courseId" = ${courseId}
      group by u.id
    )
    select k.id, k.title, k.ready, array(
      select p.id from people p
      left join "Attendance" r
        on r.username = p.username and r."classId" = k.id
      where not coalesce(r.attended, false) and not ${IS_EARLY}
        and k."heldAt" >= date_trunc('day', p."joinedAt" + interval '330 minutes')
          - interval '330 minutes'
        and not exists (
          select 1 from "Notification" n
          where n."intendedForId" = p.id
            and n."eventType" = 'ATTENDANCE_MISSED'
            and n."causedObjects"->'objectIds' @> to_jsonb(k.id)
        )
    ) as recipients
    from classes k`;
}
