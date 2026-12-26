import type { Db } from "@tutly/db";
import { isAboutCode } from "@tutly/utils/about-code";

/** An assignment is `HTML_CSS_JS` unless somebody says otherwise. */
const CODE_MODES = ["REACT", "SANDBOX", "WORKSPACE", "GIT", "CODE"] as const;

/**
 * Whether playgrounds and coding platforms are of use to a student: in a course
 * about code, or for somebody who has used one of them.
 */
export async function usesCode(
  db: Db,
  { id: userId, username }: { id: string; username: string },
  /** Only this course, or all of the student. */
  courseId?: string,
) {
  const course = {
    ...(courseId && { id: courseId }),
    enrolledUsers: { some: { username } },
  };
  const [courses, work, profile, draft] = await Promise.all([
    db.course.findMany({ where: course, select: { title: true } }),
    db.attachment.findFirst({
      where: {
        attachmentType: { in: ["ASSIGNMENT", "PRACTICE"] },
        submissionMode: { in: [...CODE_MODES] },
        OR: [{ course }, { courseId: null, class: { course } }],
      },
      select: { id: true },
    }),
    db.profile.findUnique({
      where: { userId },
      select: { professionalProfiles: true },
    }),
    db.playgroundDraft.findFirst({ where: { userId }, select: { key: true } }),
  ]);
  const links = profile?.professionalProfiles ?? {};
  return (
    courses.some(({ title }) => isAboutCode(title)) ||
    work !== null ||
    draft !== null ||
    (typeof links === "object" && Object.values(links).some(Boolean))
  );
}
