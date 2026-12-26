import type { SessionUser } from "@tutly/auth/session";
import type { Prisma } from "@tutly/db/client";

/** The courses that stand in the list of this person. */
export const seenBy = ({
  id,
  username,
  role,
}: Pick<SessionUser, "id" | "username" | "role">): Prisma.CourseWhereInput =>
  role === "STUDENT"
    ? { isPublished: true, enrolledUsers: { some: { username } } }
    : {
        // Mentors see a course from the day it opens.
        ...(role === "MENTOR" && { isPublished: true }),
        OR: [
          { createdById: id },
          { courseAdmins: { some: { id } } },
          { enrolledUsers: { some: { username } } },
          { enrolledUsers: { some: { mentorUsername: username } } },
        ],
      };
