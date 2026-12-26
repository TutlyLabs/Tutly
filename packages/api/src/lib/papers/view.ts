import type { DrawnQuestion, QuestionKind } from "@tutly/utils/papers";
import { countBlanks } from "@tutly/utils/papers";

import type { StoredPaper } from "../../schemas/papers";
import type { AskedQuestion } from "./questions";

/**
 * A question as the browser of a student gets it: by its number, options by
 * their place. No ids, so nothing found in the page helps somebody else.
 */
export interface ShownQuestion {
  number: number;
  part: number;
  kind: QuestionKind | "EXERCISE";
  text: string;
  /** In hundredths. */
  points: number;
  wrong?: number;
  options?: string[];
  left?: string[];
  right?: string[];
  blanks?: number;
  maxWords?: number;
  exerciseId?: string;
}

const inOrder = (
  options: { id: string; text: string }[],
  order: string[] = [],
) => {
  const texts = new Map(options.map(({ id, text }) => [id, text]));
  // Keeps its place, so that the places of the others stay right.
  return order.map((id) => texts.get(id) ?? "");
};

export function showQuestions(
  paper: Pick<StoredPaper, "parts">,
  drawn: DrawnQuestion[],
  questions: ReadonlyMap<string, AskedQuestion>,
  exercises: ReadonlyMap<string, string>,
): ShownQuestion[] {
  return drawn.map((item, index) => {
    const base = {
      number: index + 1,
      part: paper.parts.findIndex((part) => part.id === item.part),
      points: item.points,
      ...(item.wrong && { wrong: item.wrong }),
    };
    if (item.exercise)
      return {
        ...base,
        kind: "EXERCISE",
        text: exercises.get(item.exercise) ?? "",
        exerciseId: item.exercise,
      };
    const question = item.question && questions.get(item.question);
    if (!question) return { ...base, kind: "TEXT", text: "" };
    const { kind, text } = question;
    const body = question.body as Partial<{
      options: { id: string; text: string }[];
      left: { id: string; text: string }[];
      right: { id: string; text: string }[];
      maxWords: number;
    }>;
    return {
      ...base,
      kind,
      text,
      ...(body.options && { options: inOrder(body.options, item.order) }),
      ...(body.left && { left: inOrder(body.left, item.left) }),
      ...(body.right && { right: inOrder(body.right, item.order) }),
      ...(kind === "BLANKS" && { blanks: countBlanks(text) }),
      ...(body.maxWords && { maxWords: body.maxWords }),
    };
  });
}

/** The parts that have a name, for the headings between questions. */
export const showParts = (paper: Pick<StoredPaper, "parts">) =>
  paper.parts.map(({ title }) => title?.trim() ?? null);
