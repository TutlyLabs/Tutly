const NUMBERED_CLASS = /^(?:class|session|lecture|day)?[\s_#:.-]*0*(\d{1,3})$/i;
const NUMBERED_FOLDER =
  /^(week|module|unit|month|day|part|phase|chapter)[\s_#:.-]*0*(\d{1,3})$/i;

/** The number of a class whose title says nothing else, as in "session-52". */
export function numberInTitle(title: string) {
  const [, number] = NUMBERED_CLASS.exec(title.trim()) ?? [];
  return number ? Number(number) : null;
}

/**
 * The numbers of all classes of a course, whose titles come in order of date.
 * A class with a name of its own has one if it fills the gap between its
 * neighbours or follows the last. Without any number they are counted.
 */
export function numberClasses(titles: readonly string[]) {
  const numbers = titles.map(numberInTitle);
  if (numbers.every((number) => number === null)) {
    return titles.map((_, index) => index + 1);
  }
  let before = 0;
  let start = 0;
  for (let end = 0; end <= numbers.length; end++) {
    const after = numbers[end];
    if (after === null) continue;
    const fits = after === undefined || after - before === end - start + 1;
    if (fits) {
      for (let i = start; i < end; i++) numbers[i] = before + i - start + 1;
    }
    before = after ?? before;
    start = end + 1;
  }
  return numbers;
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
