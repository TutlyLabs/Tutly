import type { PointEventKind } from "@tutly/db";
import type { DayKey } from "@tutly/utils/engagement";
import { POINT_LIMITS } from "@tutly/utils/engagement";

import type { Tx } from "./ledger";

export interface ActiveDay {
  day: DayKey;
  /** What made it active. */
  kinds: PointEventKind[];
  /** Whether study rests on own writing, not on an open class or a timer. */
  hasProvenStudy: boolean;
}

/**
 * The days a student did something, oldest first: came to a class, handed in,
 * ran tests, wrote, or had a class open. Always read from the records themselves, so attendance that arrives months later repairs its own day.
 */
export const activeDaysOf = (
  db: Pick<Tx, "$queryRaw">,
  userId: string,
  until: DayKey,
): Promise<ActiveDay[]> => db.$queryRaw<ActiveDay[]>`
  with student as (
    select id, username from "User" where id = ${userId}
  ), handed_in as (
    select s."submissionDate",
      greatest(coalesce(a."maxSubmissions", 1), 1) as allowed,
      row_number() over (
        partition by a.id order by s."submissionDate", s.id
      ) as number
    from student
    join "EnrolledUsers" e on e.username = student.username
    join submission s on s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
    join "Attachment" a
      on a.id = s."attachmentId" and a."attachmentType" = 'ASSIGNMENT'
  ), done as (
    select 'CLASS_ATTENDED' as kind, false as proven,
      to_char(coalesce(c."startTime", c."createdAt")
        + interval '330 minutes', 'YYYY-MM-DD') as day
    from student
    join "Attendance" a on a.username = student.username and a.attended
    join "Class" c on c.id = a."classId"
    union
    select 'ASSIGNMENT_SUBMITTED', false,
      to_char("submissionDate" + interval '330 minutes', 'YYYY-MM-DD')
    from handed_in where number <= allowed
    union
    -- Their own runs that came to an end, not those of a marker.
    select 'STUDY', false,
      to_char(r."createdAt" + interval '330 minutes', 'YYYY-MM-DD')
    from student
    join "EnrolledUsers" e on e.username = student.username
    join submission s on s."enrolledUserId" = e.id
    join "SubmissionTestRun" r on r."submissionId" = s.id
      and r."triggeredByUserId" = student.id
      and r.status in ('PASSED', 'FAILED')
    union
    select 'STUDY', "writtenSec" >= ${POINT_LIMITS.studyProofSec}
        and "writtenSec" + "openSec" >= ${POINT_LIMITS.studyActiveSec}, day
    from "StudyDay"
    where "userId" = ${userId}
      and "writtenSec" + greatest("openSec", "focusSec")
        >= ${POINT_LIMITS.studyActiveSec}
  )
  select day, array_agg(kind order by kind) as kinds,
    bool_or(proven) as "hasProvenStudy"
  from done where day <= ${until} group by day order by day`;
