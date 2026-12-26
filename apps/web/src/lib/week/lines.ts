const MOST_LINES = 4;
/** More lines are fine while the letters stay nearly as large. */
const NEARLY = 0.92;

/** Of a text at size 1: its width, and how far it goes from its baseline. */
export interface Measured {
  width: number;
  up: number;
  down: number;
}
type Measure = (text: string) => Measured;

/** Latin letters stand this close, as they are drawn. */
const CLOSE = 0.93;
const FIRST = 0.815;
/** Between the lines of other scripts, which have signs above and below. */
const FREE = 0.06;
const OTHER_SCRIPT = /[^\P{L}\p{Script=Latin}]/u;

/** Where the baseline of each line is, and where the last one ends. */
function stand(lines: readonly string[], measure: Measure) {
  const isTall = OTHER_SCRIPT.test(lines.join(""));
  const baselines: number[] = [];
  let at = FIRST;
  let below = 0;
  lines.forEach((line, index) => {
    const { up, down } = isTall ? measure(line) : { up: 0, down: 0 };
    at =
      index === 0
        ? Math.max(FIRST, up)
        : at + Math.max(CLOSE, below + up + FREE);
    baselines.push(at);
    below = down;
  });
  return { baselines, height: at + Math.max(CLOSE - FIRST, below) };
}

/** Every way to break the words into so many lines, the most even one. */
function broken(
  words: readonly string[],
  count: number,
  measure: Measure,
): { lines: string[]; width: number } {
  if (count === 1) {
    const line = words.join(" ");
    return { lines: [line], width: measure(line).width };
  }
  let best: { lines: string[]; width: number } | null = null;
  for (let first = 1; first <= words.length - count + 1; first += 1) {
    const line = words.slice(0, first).join(" ");
    const rest = broken(words.slice(first), count - 1, measure);
    const width = Math.max(measure(line).width, rest.width);
    if (!best || width < best.width)
      best = { lines: [line, ...rest.lines], width };
  }
  return best!;
}

export interface Fitted {
  lines: string[];
  size: number;
  /** From the top, at size 1, like `height`. */
  baselines: number[];
  height: number;
}

/** The words as large as they fit. `measure` gives a text at size 1. */
export function fitWords(
  text: string,
  box: { width: number; height: number; largest: number },
  measure: Measure,
): Fitted {
  const words = text.trim().split(/\s+/);
  let best: Fitted = { lines: [text], size: 0, baselines: [FIRST], height: 0 };
  for (let count = 1; count <= Math.min(MOST_LINES, words.length); count += 1) {
    const { lines, width } = broken(words, count, measure);
    const place = stand(lines, measure);
    const size = Math.min(
      box.largest,
      box.width / width,
      box.height / place.height,
    );
    if (size >= best.size * NEARLY) best = { lines, size, ...place };
  }
  return { ...best, size: Math.floor(best.size) };
}
