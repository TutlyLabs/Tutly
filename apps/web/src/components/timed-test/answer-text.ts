import type { Given } from "@tutly/utils/papers";
import { isEmpty } from "@tutly/utils/papers";

import type { ShownQuestion } from "./AnswerFields";

export type RightAnswer = Given | { accepted: string[][] };

const list = (words: string[], last: string) =>
  words.length < 2
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} ${last} ${words[words.length - 1]}`;

/**
 * An answer in words, one line for each entry of a match. `null` when nothing
 * was given. Code has no words here.
 */
export function answerLines(
  question: Pick<ShownQuestion, "kind" | "options" | "left" | "right">,
  given: RightAnswer | null,
): string[] | null {
  if (given === null) return null;
  if (typeof given === "object" && "accepted" in given)
    return [
      given.accepted.map((words) => list(words.slice(0, 3), "or")).join(", "),
    ];
  if (isEmpty(given)) return null;
  if (typeof given === "string") return [given];
  const { options = [], left = [], right = [] } = question;
  if (question.kind === "MATCH")
    return left.map((text, index) => {
      const place = given[index];
      const other = typeof place === "number" ? right[place] : undefined;
      return `${text}: ${other ?? "nothing chosen"}`;
    });
  if (question.kind === "BLANKS")
    return [given.map((word) => word || "nothing").join(", ")];
  return [
    list(
      given.flatMap((place) =>
        typeof place === "number" ? (options[place] ?? []) : [],
      ),
      "and",
    ),
  ];
}
