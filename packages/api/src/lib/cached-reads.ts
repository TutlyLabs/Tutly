import {
  requireCourseReadAccess,
  resolveTargetMentorUsername,
} from "./authorization";
import { cacheCourseRead } from "./read-cache";

interface CourseInput {
  courseId: string;
  mentorUsername?: string;
}

/**
 * Course figures are the same for all instructors. A mentor sees only their own
 * group, so for everyone else the username is part of the key.
 */
export const cacheCourseStatistics = cacheCourseRead<CourseInput>({
  ttlSeconds: 300,
  authorize: async (ctx, input) => {
    await requireCourseReadAccess(ctx, input.courseId);
    if (input.mentorUsername) {
      await resolveTargetMentorUsername(ctx, input.mentorUsername);
    }
  },
  courses: ({ courseId }) => [courseId],
  sharedBy: ({ session: { user } }): Record<string, string> =>
    user.role === "INSTRUCTOR" ? {} : { username: user.username },
});
