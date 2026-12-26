export const EVERYBODY = "/tutor/manage-users";
export const CANNOT_SIGN_IN = `${EVERYBODY}?list=cannot-sign-in`;

export const personHref = (username: string) =>
  `${EVERYBODY}/person?${new URLSearchParams({ id: username }).toString()}`;

/** Add a list of people, to a course if that is known. */
export const addListHref = (courseId?: string) =>
  `${EVERYBODY}/add${courseId ? `?${new URLSearchParams({ course: courseId }).toString()}` : ""}`;

export const addOneHref = (courseId?: string) =>
  `${EVERYBODY}/new${courseId ? `?${new URLSearchParams({ course: courseId }).toString()}` : ""}`;
