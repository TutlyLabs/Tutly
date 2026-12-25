const NUMBERED_CLASS = /^(?:class|session|lecture|day)?[\s_#:.-]*0*(\d{1,3})$/i;
const NUMBERED_FOLDER =
  /^(week|module|unit|month|day|part|phase|chapter)[\s_#:.-]*0*(\d{1,3})$/i;

/** The number of a class whose title says nothing else, as in "session-52". */
export function numberInTitle(title: string) {
  const [, number] = NUMBERED_CLASS.exec(title.trim()) ?? [];
  return number ? Number(number) : null;
}

/** "session-52" reads "Class 52". A title somebody wrote stays as it is. */
export function classTitle(title: string) {
  const number = numberInTitle(title);
  return number === null ? title : `Class ${number}`;
}

/** "week-16" reads "Week 16". */
export function folderTitle(title: string) {
  const [, word, number] = NUMBERED_FOLDER.exec(title.trim()) ?? [];
  if (!word) return title;
  return `${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()} ${Number(number)}`;
}
