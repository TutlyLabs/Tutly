const MOST_LINES = 4;
/** More lines are fine while the letters stay nearly as large. */
const NEARLY = 0.92;

/** The scripts of India have signs above and below the letters. */
export const lineHeightOf = (text: string) =>
  /[\u0900-\u0dff]/.test(text) ? 1.22 : 0.93;

/** Every way to break the words into so many lines, the most even one. */
function broken(
  words: readonly string[],
  count: number,
  widthOf: (text: string) => number,
): { lines: string[]; width: number } {
  if (count === 1) {
    const line = words.join(" ");
    return { lines: [line], width: widthOf(line) };
  }
  let best: { lines: string[]; width: number } | null = null;
  for (let first = 1; first <= words.length - count + 1; first += 1) {
    const line = words.slice(0, first).join(" ");
    const rest = broken(words.slice(first), count - 1, widthOf);
    const width = Math.max(widthOf(line), rest.width);
    if (!best || width < best.width)
      best = { lines: [line, ...rest.lines], width };
  }
  return best!;
}

/** The words as large as they fit. `widthOf` measures a text at size 1. */
export function fitWords(
  text: string,
  box: { width: number; height: number; largest: number },
  widthOf: (text: string) => number,
): { lines: string[]; size: number } {
  const words = text.trim().split(/\s+/);
  let best = { lines: [text], size: 0 };
  for (let count = 1; count <= Math.min(MOST_LINES, words.length); count += 1) {
    const { lines, width } = broken(words, count, widthOf);
    const size = Math.min(
      box.largest,
      box.width / width,
      box.height / (count * lineHeightOf(text)),
    );
    if (size >= best.size * NEARLY) best = { lines, size };
  }
  return { ...best, size: Math.floor(best.size) };
}
