import type { Db } from "@tutly/db";
import type { DayKey } from "@tutly/utils/engagement";
import { Prisma } from "@tutly/db/client";
import { addDays, dayKeyOf } from "@tutly/utils/engagement";

import type { ProfileSection } from "./audience";
import { activeDaysOf } from "../engagement/activity";
import { loadStreak } from "../engagement/streak";
import { pointsCtes } from "../points";
import { TEST_RUNNER_SOURCE } from "../test-run-scoring";
import { RUNS_IN_BROWSER } from "./project";

/** Below these a number would say more about the start than about the person. */
const STRONG = { reviewed: 3, activeDays: 60 } as const;

interface Student {
  id: string;
  username: string;
  organizationId: string | null;
}

export interface ProvenSkill {
  name: string;
  /** Assignments with a score whose code uses it. */
  count: number;
  lastAt: Date;
}

const scored = (username: string) =>
  pointsCtes(Prisma.sql`e.username = ${username}`);

const getSkills = (db: Db, username: string) => db.$queryRaw<ProvenSkill[]>`
  with ${scored(username)}
  select skill.name, count(*)::int as count,
    max(counted."submissionDate") as "lastAt"
  from counted
  join submission s on s.id = counted.id
  cross join lateral jsonb_array_elements_text(
    case jsonb_typeof(s.skills) when 'array' then s.skills else '[]' end
  ) as skill(name)
  group by skill.name
  order by count desc, "lastAt" desc, skill.name`;

async function getCounts(db: Db, username: string) {
  const [row] = await db.$queryRaw<{ reviewed: number; unread: number }[]>`
    with ${scored(username)}
    select
      count(*) filter (where exists (
        select 1 from "Point" p where p."submissionId" = counted.id
          and p.source is distinct from ${TEST_RUNNER_SOURCE}
      ))::int as reviewed,
      count(*) filter (where s.skills is null
        and a."submissionMode"::text in (${Prisma.join(RUNS_IN_BROWSER)})
      )::int as unread
    from counted
    join submission s on s.id = counted.id
    join "Attachment" a on a.id = counted."attachmentId"`;
  return row ?? { reviewed: 0, unread: 0 };
}

async function getYear(db: Db, student: Student, now: Date) {
  const today = dayKeyOf(now);
  const from: DayKey = addDays(today, -364);
  const [active, { bestRun }] = await Promise.all([
    activeDaysOf(db, student.id, today),
    loadStreak(db, student, now),
  ]);
  const days = active
    .filter(({ day }) => day >= from)
    // Only how much was done, not what: attendance is nobody else's business.
    .map(({ day, kinds }) => ({ day, amount: kinds.length }));
  return { from, days, activeDays: days.length, longestRun: bestRun };
}

/** What stands behind a student's profile, counted and never typed in. */
export async function getProof(
  db: Db,
  student: Student,
  { isSelf, shows }: { isSelf: boolean; shows: ReadonlySet<ProfileSection> },
  now = new Date(),
) {
  const [skills, { reviewed, unread }, year] = await Promise.all([
    shows.has("skills") ? getSkills(db, student.username) : [],
    getCounts(db, student.username),
    shows.has("activity") ? getYear(db, student, now) : null,
  ]);
  const isStrong = (year?.activeDays ?? 0) >= STRONG.activeDays;
  return {
    skills,
    /** Hand-ins nobody has looked into yet, see the job `read-skills`. */
    unread: isSelf ? unread : 0,
    reviewed:
      shows.has("projects") && reviewed >= STRONG.reviewed ? reviewed : null,
    activeDays: isStrong ? (year?.activeDays ?? null) : null,
    year: isStrong || isSelf ? year : null,
  };
}
