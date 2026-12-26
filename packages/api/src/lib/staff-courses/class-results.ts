import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { ClassResults } from "../../schemas/staff-courses";
import type { RosterScope } from "../attendance";
import { IS_EVALUATED } from "../assignment-lists";
import { getRosterSummary } from "../attendance";

/** Who came and who handed in. For a mentor only the own students count. */
export async function classResults(
  db: Db,
  scope: RosterScope,
): Promise<Omit<ClassResults, "canManage">> {
  const ofGroup = scope.mentorUsername
    ? Prisma.sql`and e."mentorUsername" = ${scope.mentorUsername}`
    : Prisma.empty;
  const [roster, work] = await Promise.all([
    getRosterSummary(db, scope),
    db.$queryRaw<ClassResults["work"]>`
      select a.id,
        count(distinct e.username)::int as "handedIn",
        (count(s.id) filter (
          where e.id is not null and not ${IS_EVALUATED}
        ))::int as "toMark"
      from "Attachment" a
      left join submission s on s."attachmentId" = a.id
        and s.status = 'SUBMITTED'
      left join "EnrolledUsers" e on e.id = s."enrolledUserId"
        and e."courseId" = ${scope.courseId} ${ofGroup}
      where a."classId" = ${scope.classId}
        and a."attachmentType" = 'ASSIGNMENT'
      group by a.id
      order by a.id`,
  ]);
  return {
    students: roster.enrolled,
    present: roster.recorded > 0 ? roster.attended : null,
    work,
  };
}
