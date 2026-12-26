const query = (params: Record<string, string | undefined>) =>
  new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  ).toString();

export const ALL_WORK = "/tutor/assignments";

export const newWorkHref = (courseId: string, classId?: string) =>
  `${ALL_WORK}/new?${query({ course: courseId, class: classId })}`;

export const editWorkHref = (id: string) => `${ALL_WORK}/edit?${query({ id })}`;

/** `from` a course, `into` others, with one assignment chosen already. */
export const copyWorkHref = (into: string, from?: string, only?: string) =>
  `${ALL_WORK}/copy?${query({ into, from, only })}`;

/** The starter code and the tests, in the editor. */
export const workFilesHref = (id: string) =>
  `/playgrounds/sandbox?${query({ assignmentId: id, editTemplate: "true" })}`;
