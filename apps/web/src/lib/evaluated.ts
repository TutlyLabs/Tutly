interface Mark {
  category?: string;
  score: number;
  maxScore?: number | null;
}

interface Submission {
  points?: Mark[];
  review?: { status: string } | null;
}

/** Saving marks does not touch the review, so either one is enough. */
export const isEvaluated = ({ points, review }: Submission) =>
  !!points?.length ||
  review?.status === "REVIEWED" ||
  review?.status === "AUTO_SCORED";

export const scoreOf = ({ points = [] }: Submission) =>
  points.reduce((sum, mark) => sum + mark.score, 0);

/** Both marking forms take 0 to 10 without storing it. Test runs store it. */
const FORM_MAX = 10;

function maxOf({ category, score, maxScore }: Mark) {
  if (maxScore) return maxScore;
  return category && category !== "TESTS" && score <= FORM_MAX ? FORM_MAX : 0;
}

/** For the student's own work: "Evaluated, 18/20". */
export function evaluationLabel(submission: Submission) {
  const marks = submission.points ?? [];
  if (marks.length === 0) return "Evaluated";
  const score = scoreOf(submission);
  const isMaxKnown = marks.every((mark) => maxOf(mark) > 0);
  const max = marks.reduce((sum, mark) => sum + maxOf(mark), 0);
  return isMaxKnown ? `Evaluated, ${score}/${max}` : `Evaluated, ${score}`;
}

/** One label for several attempts: the best attempt with marks counts. */
export function countedAttempt<T extends Submission>(attempts: T[]) {
  const evaluated = attempts.filter(isEvaluated);
  const marked = evaluated.filter(({ points }) => !!points?.length);
  return (marked.length > 0 ? marked : evaluated).reduce<T | undefined>(
    (best, attempt) =>
      !best || scoreOf(attempt) > scoreOf(best) ? attempt : best,
    undefined,
  );
}
