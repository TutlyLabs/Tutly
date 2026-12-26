type Role = string | null | undefined;

/** An instructor runs their own courses, an admin all of the college. */
export const runsCourses = (role: Role) =>
  role === "INSTRUCTOR" || role === "ADMIN";

/** Whoever runs courses, and the mentors, who look after a group. */
export const worksWithStudents = (role: Role) =>
  runsCourses(role) || role === "MENTOR";
