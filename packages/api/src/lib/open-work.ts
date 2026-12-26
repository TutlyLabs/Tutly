import type { Prisma } from "@tutly/db/client";

/**
 * Assignments a student has not handed in. Like the page itself: a course that
 * is over leaves nothing to do.
 */
export function openWorkOf(
  username: string,
  now: Date,
): Prisma.AttachmentWhereInput {
  const isRunning = { OR: [{ endDate: null }, { endDate: { gte: now } }] };
  const course: Prisma.CourseWhereInput = {
    isPublished: true,
    ...isRunning,
    enrolledUsers: { some: { username, ...isRunning } },
  };
  return {
    attachmentType: "ASSIGNMENT",
    OR: [{ course }, { courseId: null, class: { course } }],
    submissions: { none: { enrolledUser: { username }, status: "SUBMITTED" } },
  };
}
