import { Prisma } from "@tutly/db/client";

/** Points that a person gave to the submission `s`. */
export const HAS_OWN_POINTS = Prisma.sql`exists (
  select 1 from "Point" p
  where p."submissionId" = s.id and p.category <> 'TESTS'
)`;

/**
 * The one rule for "marked", for every list and number: a person marked the
 * submission `s`, or it passed every test. Points of a run with failed tests do
 * not mean that somebody looked at it, so it stays with the mentor.
 */
export const IS_MARKED = Prisma.sql`(
  ${HAS_OWN_POINTS}
  or exists (
    select 1 from "SubmissionReview" r
    where r."submissionId" = s.id
      and r.status in ('REVIEWED', 'AUTO_SCORED')
  )
  or (
    exists (select 1 from "Point" p where p."submissionId" = s.id)
    and not exists (
      select 1 from "SubmissionReview" r
      where r."submissionId" = s.id and r.status = 'NEEDS_REVIEW'
    )
  )
)`;
