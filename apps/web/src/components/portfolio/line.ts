import type { Page } from "./types";

/** The line under the name: their own, or what they are learning. */
export const lineOf = ({ profile, enrolledUsers, role }: Page) => {
  const own = profile?.headline?.trim();
  if (own) return own;
  const course = enrolledUsers.find((each) => each.course)?.course?.title;
  if (role === "STUDENT") return course ? `Learning ${course}` : null;
  return role === "MENTOR"
    ? "Mentor"
    : role === "INSTRUCTOR"
      ? "Teacher"
      : null;
};
