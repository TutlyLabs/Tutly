import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

export const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Course not found" });

/** Refuses everybody but the person who made it. */
export async function ownCourse(
  db: Pick<Db, "course">,
  userId: string,
  courseId: string,
) {
  const course = await db.course.findFirst({
    where: { id: courseId, createdById: userId, isPersonal: true },
    select: {
      id: true,
      title: true,
      madeBy: true,
      perWeek: true,
      shareKey: true,
    },
  });
  if (!course) throw notFound();
  return course;
}
