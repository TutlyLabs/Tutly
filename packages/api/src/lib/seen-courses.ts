import type { SessionUser } from "@tutly/auth/session";
import type { Prisma } from "@tutly/db/client";

/**
 * An admin has every course of the college, without being in any of them. It
 * goes by who made the course, so one a student makes alone is left out.
 */
export const ofTheCollege = ({
  role,
  organizationId,
}: Pick<SessionUser, "role" | "organizationId">): Prisma.CourseWhereInput[] =>
  role === "ADMIN" && organizationId
    ? [{ createdBy: { organizationId }, isPersonal: false }]
    : [];

type Viewer = Pick<SessionUser, "id" | "username" | "role" | "organizationId">;

/** The courses that stand in the list of this person. */
export const seenBy = (viewer: Viewer): Prisma.CourseWhereInput => {
  const { id, username, role } = viewer;
  return role === "STUDENT"
    ? { isPublished: true, enrolledUsers: { some: { username } } }
    : {
        // Mentors see a course from the day it opens.
        ...(role === "MENTOR" && { isPublished: true }),
        OR: [
          { createdById: id },
          { courseAdmins: { some: { id } } },
          { enrolledUsers: { some: { username } } },
          { enrolledUsers: { some: { mentorUsername: username } } },
          ...ofTheCollege(viewer),
        ],
      };
};
