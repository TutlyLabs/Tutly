import { classHref } from "@/components/learn/ClassRow";
import { capital, dayName, timeOfDay } from "@/lib/when";

export const QUESTIONS_HREF = "/doubts";

/** The class, at the second the question is about. */
export const secondHref = (
  courseId: string,
  classId: string,
  atSec: number | null,
) => classHref(courseId, classId) + (atSec ? `&at=${atSec}` : "");

export const answerWords = (count: number) =>
  count === 0
    ? "No answer yet"
    : `${count} ${count === 1 ? "answer" : "answers"}`;

/** "Yesterday, 6:20 pm" */
export const askedAt = (at: Date, now = new Date()) =>
  `${capital(dayName(at, now))}, ${timeOfDay(at)}`;

const LONGEST_TITLE = 280;

/** A question is the title of its page, unless it is a whole text. */
export const isTitle = (text: string) =>
  text.length <= LONGEST_TITLE && !/\n|```/.test(text.trim());

/** What the field asks for. */
export function answerHint({
  isOwn,
  answers,
  teaches,
}: {
  isOwn: boolean;
  answers: number;
  teaches: boolean;
}) {
  if (isOwn) return answers > 0 ? "Write back" : "Add something";
  return answers > 0 || teaches ? "Write an answer" : "Do you know it?";
}
