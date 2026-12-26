export const ALL_TESTS = "/tutor/tests";
export const ALL_QUESTIONS = `${ALL_TESTS}/questions`;

export const newTestHref = (courseId: string) =>
  `${ALL_TESTS}/edit?course=${courseId}`;
export const editTestHref = (id: string) => `${ALL_TESTS}/edit?id=${id}`;
export const tryTestHref = (id: string) => `${ALL_TESTS}/try?id=${id}`;
export const roomHref = (id: string) => `${ALL_TESTS}/room?id=${id}`;
export const resultsHref = (id: string) => `${ALL_TESTS}/results?id=${id}`;
