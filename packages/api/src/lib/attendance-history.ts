import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

export interface HistoryScope {
  courseId: string;
  /** Limits the students to those of one mentor. */
  mentorUsername?: string;
  section?: string;
  search?: string;
  usernames?: string[];
  /** Classes held after this moment do not count. */
  until: Date;
}

const MARKS = { p: "THERE", e: "EARLY", a: "AWAY" } as const;
type Letter = keyof typeof MARKS;
/** `EARLY`: in the report, but for too short. */
export type AttendanceMark = (typeof MARKS)[Letter];

/** `EARLY` for a record `r`. After "was not there" the minutes do not count. */
export const IS_EARLY = Prisma.sql`(
  not coalesce(r.attended, false) and coalesce(r."attendedDuration", 0) > 0
  and not exists (
    select 1 from unnest(r.data) entry where entry ->> 'SetBy' is not null
  )
)`;

interface HistoryRow {
  id: string;
  username: string;
  name: string;
  image: string | null;
  /** One letter for each class, the latest first. */
  marks: string;
}

export interface History extends Omit<HistoryRow, "marks"> {
  attended: number;
  held: number;
  /** At most five, the oldest first. */
  last: AttendanceMark[];
  missedInARow: number;
}

/**
 * How often each student of a course was there. A class counts when its
 * attendance was taken, from the day the student joined, or from the first
 * class with a record when that is earlier.
 */
export async function attendanceHistory(
  db: Db,
  { courseId, mentorUsername, section, search, usernames, until }: HistoryScope,
): Promise<History[]> {
  const pattern = `%${search?.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await db.$queryRaw<HistoryRow[]>`
    with held as (
      select k.id, coalesce(k."startTime", k."createdAt") as "heldAt"
      from "Class" k
      where k."courseId" = ${courseId}
        and coalesce(k."startTime", k."createdAt") <= ${until}
        and exists (select 1 from "Attendance" a where a."classId" = k.id)
    ), records as (
      select r.username, r."classId", h."heldAt",
        case when r.attended then 'p' when ${IS_EARLY} then 'e' else 'a' end
          as mark
      from held h join "Attendance" r on r."classId" = h.id
    ), people as (
      select u.id, u.username, u.name, u.image, min(e."startDate") as "joinedAt"
      from "EnrolledUsers" e
      join "User" u on u.username = e.username and u.role = 'STUDENT'
      where e."courseId" = ${courseId}
        ${
          mentorUsername
            ? Prisma.sql`and e."mentorUsername" = ${mentorUsername}`
            : Prisma.empty
        }
        ${section ? Prisma.sql`and e.section = ${section}` : Prisma.empty}
        ${
          usernames
            ? Prisma.sql`and e.username = any(${usernames}::text[])`
            : Prisma.empty
        }
        ${
          search
            ? Prisma.sql`and (u.name ilike ${pattern} or u.username ilike ${pattern})`
            : Prisma.empty
        }
      group by u.id
    ), first_record as (
      select username, min("heldAt") as "heldAt" from records group by username
    )
    select p.id, p.username, p.name, p.image, coalesce(
      string_agg(coalesce(r.mark, 'a'), '' order by h."heldAt" desc, h.id)
        filter (where h.id is not null), ''
    ) as marks
    from people p
    left join first_record f on f.username = p.username
    left join held h on h."heldAt" >= least(f."heldAt",
      date_trunc('day', p."joinedAt" + interval '330 minutes')
        - interval '330 minutes')
    left join records r on r.username = p.username and r."classId" = h.id
    group by p.id, p.username, p.name, p.image
    order by p.username`;

  return rows.map(({ marks, ...student }) => ({
    ...student,
    attended: marks.split("p").length - 1,
    held: marks.length,
    last: [...marks.slice(0, 5)]
      .reverse()
      .map((letter) => MARKS[letter as Letter]),
    missedInARow: /^a*/.exec(marks)![0].length,
  }));
}
