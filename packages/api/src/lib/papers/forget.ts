import type { Db } from "@tutly/db";

import { sqlTime } from "./sitting";

/**
 * Deletes what was noticed during tests, after as many days as the college has
 * set. Answers and marks stay.
 */
export function deleteOldRecords(db: Db, now = new Date()): Promise<number> {
  return db.$executeRaw`
    update submission s
    set sitting = (s.sitting - 'awaySince' - 'waitsSince')
      || '{"log": [], "left": 0}'::jsonb
    from "Attachment" a
    join "Course" c on c.id = a."courseId"
    join "User" u on u.id = c."createdById"
    left join "Organization" o on o.id = u."organizationId"
    where a.id = s."attachmentId" and a."attachmentType" = 'TEST'
      and s.status = 'SUBMITTED' and s.sitting is not null
      and jsonb_array_length(s.sitting->'log') > 0
      and a."dueDate" + make_interval(days => coalesce(o."testLogDays", 90))
        < ${sqlTime(now)}`;
}
