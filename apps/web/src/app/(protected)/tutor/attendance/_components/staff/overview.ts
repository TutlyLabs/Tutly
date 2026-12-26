import type { RouterOutputs } from "@/trpc/react";

import type { StaffClass, StaffCourse } from "../reports/types";

type Answer = RouterOutputs["attendances"]["overview"];
type AnswerClass = Answer["courses"][number]["classes"][number];

export type ClassOverview = StaffClass & AnswerClass;

export interface Overview {
  courses: StaffCourse[];
  /** Newest first, of all courses together. */
  classes: ClassOverview[];
  openNames: Answer["openNames"];
}

export const toOverview = ({ courses, openNames }: Answer): Overview => ({
  courses: courses.map(({ id, title, students }) => ({ id, title, students })),
  classes: courses
    .flatMap(({ classes }) => classes)
    .sort((a, b) => b.heldAt.getTime() - a.heldAt.getTime()),
  openNames,
});

/** A report counts even when none of the viewer's students are in it. */
export const hasAttendance = ({
  isTaken,
  report,
}: Pick<ClassOverview, "isTaken" | "report">) => isTaken || report !== null;

const TREND = 12;

/** The newest classes of one course that have attendance, from old to new. */
export function trendOf(classes: readonly ClassOverview[]) {
  const done = classes.filter(hasAttendance);
  const courseId = done[0]?.courseId;
  return done
    .filter((item) => item.courseId === courseId)
    .slice(0, TREND)
    .reverse();
}

export const hasOpenNames = ({ classes }: Answer["courses"][number]) =>
  classes.some(({ report }) => (report?.openNames ?? 0) > 0);
