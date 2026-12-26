import { runsCourses } from "@tutly/auth/roles";
import type { Db } from "@tutly/db";

interface Viewer {
  username: string;
  role: string;
}

interface RepoAccess {
  repoPath: string;
  canRead: boolean;
  canWrite: boolean;
}

const isTeacher = (viewer: Viewer) => runsCourses(viewer.role);

async function isEnrolled(db: Db, viewer: Viewer, courseId: string) {
  const enrolment = await db.enrolledUsers.findFirst({
    where: { username: viewer.username, courseId },
    select: { id: true },
  });
  return enrolment !== null;
}

/** An assignment's template repository, for people enrolled in its course. */
export async function assignmentRepoAccess(
  db: Db,
  viewer: Viewer,
  assignmentId: string,
): Promise<RepoAccess | null> {
  const assignment = await db.attachment.findUnique({
    where: { id: assignmentId },
    select: { gitTemplateRepo: true, courseId: true },
  });
  if (!assignment?.gitTemplateRepo || !assignment.courseId) return null;

  const enrolled = await isEnrolled(db, viewer, assignment.courseId);
  return {
    repoPath: assignment.gitTemplateRepo,
    canRead: enrolled,
    canWrite: enrolled && isTeacher(viewer),
  };
}

/** A submission repository, for its student, their mentor and course teachers. */
export async function submissionRepoAccess(
  db: Db,
  viewer: Viewer,
  submissionId: string,
): Promise<RepoAccess | null> {
  const submission = await db.submission.findUnique({
    where: { id: submissionId },
    select: {
      gitRepoPath: true,
      enrolledUser: { select: { username: true, mentorUsername: true } },
      assignment: { select: { courseId: true } },
    },
  });
  if (!submission?.gitRepoPath) return null;

  const { username, mentorUsername } = submission.enrolledUser;
  const canWrite =
    username === viewer.username || mentorUsername === viewer.username;
  const { courseId } = submission.assignment;

  return {
    repoPath: submission.gitRepoPath,
    canWrite,
    canRead:
      canWrite ||
      (isTeacher(viewer) &&
        courseId !== null &&
        (await isEnrolled(db, viewer, courseId))),
  };
}
