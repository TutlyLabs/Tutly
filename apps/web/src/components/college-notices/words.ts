import type { RouterOutputs } from "@/trpc/react";
import { capital, dayName, timeOfDay } from "@/lib/when";

export type Notice = RouterOutputs["collegeNotices"]["list"]["items"][number];
export type NoticeOptions = RouterOutputs["collegeNotices"]["options"];
type Readers = NonNullable<RouterOutputs["collegeNotices"]["one"]>;
type Role = Readers["roles"][number];

/** How the address calls the chat of the college. */
export const NOTICES = "notices";
export const NOTICES_HREF = `/community?g=${NOTICES}`;
export const NOTICES_NAME = "College notices";

export const ROLES: Record<Role, string> = {
  STUDENT: "Students",
  MENTOR: "Mentors",
  INSTRUCTOR: "Teachers",
  ADMIN: "Office",
};
const ALL_ROLES = Object.keys(ROLES) as Role[];

/** One chip: everybody, a role, or a course. */
export interface ReaderChoice {
  key: string;
  label: string;
  roles: Role[];
  courseIds: string[];
}

const EVERYBODY: ReaderChoice = {
  key: "everybody",
  label: "Everybody",
  roles: ALL_ROLES,
  courseIds: [],
};

export const choicesOf = (
  courses: NoticeOptions["courses"],
): ReaderChoice[] => [
  EVERYBODY,
  ...(["STUDENT", "MENTOR", "INSTRUCTOR"] as const).map((role) => ({
    key: role,
    label: `All ${ROLES[role].toLowerCase()}`,
    roles: [role],
    courseIds: [],
  })),
  ...courses.map(({ id, title }) => ({
    key: id,
    label: title,
    roles: [],
    courseIds: [id],
  })),
];

/** Everybody makes the others needless, and one of the others ends it. */
export const withChoice = (
  chosen: readonly ReaderChoice[],
  choice: ReaderChoice,
): ReaderChoice[] =>
  choice.key === EVERYBODY.key
    ? [choice]
    : [...chosen.filter(({ key }) => key !== EVERYBODY.key), choice];

export const toReaders = (chosen: readonly ReaderChoice[]) => ({
  roles: chosen.flatMap(({ roles }) => roles),
  courseIds: chosen.flatMap(({ courseIds }) => courseIds),
});

const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** "All students and Nursing, year 1", for one that was sent. */
export function readersWords(
  { roles, courseIds }: Pick<Readers, "roles" | "courseIds">,
  courses: NoticeOptions["courses"],
) {
  if (roles.length === ALL_ROLES.length) return EVERYBODY.label;
  const known = courses.filter(({ id }) => courseIds.includes(id));
  const over = courseIds.length - known.length;
  return list.format([
    ...roles.map((role) => `All ${ROLES[role].toLowerCase()}`),
    ...known.map(({ title }) => title),
    ...(over > 0
      ? [over === 1 ? "a course that is over" : `${over} courses that are over`]
      : []),
  ]);
}

/** "Yesterday, 11:20 am", and only the day of an older one. */
export function sentAt(at: Date, now = new Date()) {
  const day = dayName(at, now);
  const isNear = day === "today" || day === "yesterday";
  return isNear ? `${capital(day)}, ${timeOfDay(at)}` : capital(day);
}
