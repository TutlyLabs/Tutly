export const NEW_COURSE = "/courses/own/new";
export const ownCourseHref = (id: string) =>
  `/courses/own?id=${encodeURIComponent(id)}`;
export const editCourseHref = (id: string) =>
  `/courses/own/edit?id=${encodeURIComponent(id)}`;
/** Everybody who has it can open it. */
export const sharedCoursePath = (key: string) => `/c/${key}`;
/** The same course inside the app. */
export const sharedCourseHref = (key: string) =>
  `/courses/own/shared?key=${encodeURIComponent(key)}`;
