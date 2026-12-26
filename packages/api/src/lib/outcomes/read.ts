import type { Db } from "@tutly/db";
import type {
  DrawnQuestion,
  Given,
  Mark,
  OutcomeAnswer,
} from "@tutly/utils/papers";
import { isEmpty, questionReach, USUAL_RULES } from "@tutly/utils/papers";

import type { CourseOutcomes } from "../../schemas/outcomes";
import { closeAndMark } from "../papers/mark";
import { askedInCourse, storedOutcomes } from "./questions";

interface SatRow {
  testId: string;
  drawn: DrawnQuestion[];
  points: Mark[] | null;
  answers: Record<string, Given | null> | null;
  /** Numbers of the questions that a person has marked. */
  byHand: string[];
  /** Exercises this student has handed in. */
  exercises: string[];
}

/** One test of each student. Only what is counted, the rest is much more. */
const satIn = (db: Db, testIds: string[]) => db.$queryRaw<SatRow[]>`
  select distinct on (s."attachmentId", e.username)
    s."attachmentId" as "testId", s.sitting->'drawn' as drawn,
    s.sitting->'marks'->'points' as points, s.data->'answers' as answers,
    array(
      select jsonb_object_keys(coalesce(s.sitting->'byHand', '{}'::jsonb))
    ) as "byHand",
    array(
      select distinct x."attachmentId" from submission x
      join "Attachment" a on a.id = x."attachmentId"
      where x."enrolledUserId" = e.id and x.status = 'SUBMITTED'
        and a."partOfId" = s."attachmentId"
    ) as exercises
  from submission s
  join "EnrolledUsers" e on e.id = s."enrolledUserId"
  join "User" u on u.username = e.username and u.role = 'STUDENT'
  where s."attachmentId" = any(${testIds}::text[])
    and s.status = 'SUBMITTED' and s.sitting is not null
  order by s."attachmentId", e.username, s."createdAt"`;

const keyOf = (testId: string, item: string) => `${testId} ${item}`;

function answersByItem(sat: SatRow[]) {
  const answers = new Map<string, OutcomeAnswer[]>();
  for (const { testId, drawn, points, byHand, exercises, ...row } of sat) {
    drawn.forEach(({ item, exercise, points: max }, index) => {
      const number = String(index + 1);
      const isMissing = exercise
        ? !exercises.includes(exercise)
        : isEmpty(row.answers?.[number]);
      const key = keyOf(testId, item);
      const own = answers.get(key) ?? [];
      own.push({
        points: points?.[index] ?? null,
        max,
        isEmpty: isMissing && !byHand.includes(number),
      });
      answers.set(key, own);
    });
  }
  return answers;
}

export async function courseOutcomes(
  db: Db,
  courseId: string,
): Promise<Omit<CourseOutcomes, "canChangeRules">> {
  const stored = await storedOutcomes(db, courseId);
  const rules = stored.rules ?? USUAL_RULES;
  const asked = await askedInCourse(db, courseId, stored);
  const testIds = [...new Set(asked.map(({ test }) => test.id))];
  for (const testId of testIds) await closeAndMark(db, { testId });
  const answers = answersByItem(await satIn(db, testIds));
  return {
    rules: { answer: rules.answer, levels: [...rules.levels] },
    outcomes: stored.list,
    questions: asked.map(({ item, ...question }) => ({
      ...question,
      ...questionReach(answers.get(keyOf(question.test.id, item)) ?? [], rules),
    })),
  };
}
