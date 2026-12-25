interface EvaluatedInput {
  points?: unknown[];
  review?: { status: string } | null;
}

/** Saving marks does not touch the review, so either one is enough. */
export const isEvaluated = ({ points, review }: EvaluatedInput) =>
  !!points?.length ||
  review?.status === "REVIEWED" ||
  review?.status === "AUTO_SCORED";
