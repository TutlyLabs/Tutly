import type { Given } from "@tutly/utils/papers";
import { isEmpty } from "@tutly/utils/papers";

import type { ShownQuestion } from "./AnswerFields";
import type { Spot } from "./frame";

export const spotsOf = (
  questions: ShownQuestion[],
  answers: Record<string, Given | null>,
  later: number[],
): Spot[] =>
  questions.map(({ number, part }) => ({
    number,
    part,
    isAnswered: !isEmpty(answers[number]),
    isLater: later.includes(number),
  }));

const TYPING = /^(?:INPUT|TEXTAREA|SELECT)$/;

export type Key =
  | { do: "choose"; place: number }
  | { do: "next" | "back" | "later" };

/** What a key means, or `null` while somebody types or uses a shortcut. */
export function keyOf(
  event: Pick<
    KeyboardEvent,
    "key" | "ctrlKey" | "metaKey" | "altKey" | "defaultPrevented"
  > & { target: unknown },
  options: number,
): Key | null {
  const { key, ctrlKey, metaKey, altKey, defaultPrevented } = event;
  if (ctrlKey || metaKey || altKey || defaultPrevented) return null;
  const target = event.target as Partial<HTMLElement> | null;
  if (
    TYPING.test(target?.tagName ?? "") ||
    target?.isContentEditable ||
    target?.closest?.("[role=combobox],[role=listbox],[role=dialog],.cm-editor")
  )
    return null;
  if (/^[1-9]$/.test(key))
    return Number(key) <= options
      ? { do: "choose", place: Number(key) - 1 }
      : null;
  if (key === "ArrowRight") return { do: "next" };
  if (key === "ArrowLeft") return { do: "back" };
  if (key.toLowerCase() === "b") return { do: "later" };
  // Enter on a button presses that button.
  if (
    key === "Enter" &&
    target?.tagName !== "BUTTON" &&
    target?.tagName !== "A"
  )
    return { do: "next" };
  return null;
}
