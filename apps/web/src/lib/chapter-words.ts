/** "5 chapters. One line has no time and is left out." */
export function chapterWords(count: number, without: number) {
  const found = `${count} ${count === 1 ? "chapter" : "chapters"}.`;
  if (without === 0) return found;
  return without === 1
    ? `${found} One line has no time and is left out.`
    : `${found} ${without} lines have no time and are left out.`;
}
