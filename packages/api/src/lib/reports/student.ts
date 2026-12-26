import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { OneStudent } from "../../schemas/reports";
import type { ReportScope } from "./people";
import { PERSON, readCourse } from "../home/own-course";
import { studentsIn } from "./people";

/** One student in one course, as staff see them. */
export async function studentReport(
  db: Db,
  scope: ReportScope,
  username: string,
  now = new Date(),
): Promise<OneStudent> {
  const { courseId } = scope;
  const [{ students }, enrolment] = await Promise.all([
    studentsIn(db, { ...scope, username }, now),
    db.enrolledUsers.findFirst({
      where: { courseId, username },
      select: {
        startDate: true,
        course: {
          select: { id: true, title: true, createdBy: { select: PERSON } },
        },
      },
      orderBy: { startDate: "asc" },
    }),
  ]);
  const [found] = students;
  if (!found || !enrolment?.course) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Student not found" });
  }
  const { createdBy, ...course } = enrolment.course;
  const { classes, work } = await readCourse(
    db,
    found.person,
    {
      ...course,
      teacher: createdBy,
      mentor: found.mentor,
      joinedAt: enrolment.startDate,
      isOver: false,
    },
    now,
  );
  const runs = await db.submissionTestRun.findMany({
    where: {
      assignmentId: { in: work.map(({ id }) => id) },
      submission: { enrolledUser: { username } },
    },
    select: {
      assignmentId: true,
      visiblePassed: true,
      visibleTotal: true,
      hiddenPassed: true,
      hiddenTotal: true,
    },
    distinct: ["assignmentId"],
    orderBy: [{ assignmentId: "asc" }, { createdAt: "desc" }],
  });
  const runOf = new Map(runs.map((run) => [run.assignmentId, run]));

  return {
    ...found,
    assignments: work
      .sort((a, b) => b.givenAt.getTime() - a.givenAt.getTime())
      .map(({ id, title, classNumber, status, submissions }) => {
        const run = runOf.get(id);
        const total = run ? run.visibleTotal + run.hiddenTotal : 0;
        const handedIn = submissions
          .filter((item) => item.status === "SUBMITTED")
          .map(({ submissionDate }) => submissionDate.getTime());
        return {
          id,
          title,
          classNumber,
          handedInAt:
            handedIn.length > 0 ? new Date(Math.max(...handedIn)) : null,
          hasStarted: submissions.length > 0,
          mark:
            status.kind === "marked"
              ? { score: status.score, maxScore: status.maxScore }
              : null,
          tests:
            run && total > 0
              ? { passed: run.visiblePassed + run.hiddenPassed, total }
              : null,
        };
      }),
    missed: classes
      .filter(({ counts, attended }) => counts && !attended)
      .map(({ id, number, title, date, hasVideo, isOpened }) => ({
        id,
        number,
        title,
        heldAt: date,
        openedRecording: hasVideo ? isOpened : null,
      })),
  };
}
