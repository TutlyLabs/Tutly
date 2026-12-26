import { indiaDay } from "@/lib/due-date";

import type { StaffWorkPage } from "../one/StaffAssignment";

/** Exercises have a form of their own. */
export type FormMode = Exclude<StaffWorkPage["mode"], "CODE">;
export type FormWork = Omit<StaffWorkPage, "mode"> & { mode: FormMode };

/** What the form holds when it is saved. */
export interface Edited {
  title: string;
  link: string;
  /** "2026-12-30", or nothing. */
  due: string;
  attempts: number;
  mode: FormMode;
  /** `undefined` while nobody has changed it. */
  text: unknown;
}

type Work = Pick<
  FormWork,
  "title" | "link" | "dueDate" | "attempts" | "mode" | "details" | "detailsJson"
>;

const dayOf = (date: Date | null) => (date ? indiaDay(date) : "");

/**
 * The same change for the assignment of another batch. Whatever was not
 * changed stays, as that batch may have a due date of its own.
 */
export function changeFor(other: Work, before: Work, after: Edited) {
  const { title, link, due, attempts, mode, text } = after;
  const pick = <T>(hasChanged: boolean, mine: T, theirs: T) =>
    hasChanged ? mine : theirs;
  const day = pick(due !== dayOf(before.dueDate), due, dayOf(other.dueDate));
  return {
    title: pick(title !== before.title, title, other.title),
    link:
      pick(link !== (before.link ?? ""), link, other.link ?? "") || undefined,
    dueDate: day ? new Date(day) : undefined,
    maxSubmissions: pick(
      attempts !== (before.attempts ?? 1),
      attempts,
      other.attempts ?? 1,
    ),
    submissionMode: pick(mode !== before.mode, mode, other.mode),
    ...(text === undefined
      ? {
          details: other.details ?? undefined,
          detailsJson: other.detailsJson ?? undefined,
        }
      : { detailsJson: text }),
  };
}
