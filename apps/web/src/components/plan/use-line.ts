import { useMemo, useState } from "react";

import type { FoundWords, ReadLine } from "@tutly/utils/planner";
import { readLine } from "@tutly/utils/planner";

export interface Mark {
  start: number;
  end: number;
}

/** Words that stand next to each other become one mark: "saturday 11am". */
export function marksOf(text: string, found: readonly FoundWords[]): Mark[] {
  const marks: Mark[] = [];
  for (const { start, end } of found) {
    const last = marks[marks.length - 1];
    if (last && !text.slice(last.end, start).trim()) last.end = end;
    else marks.push({ start, end });
  }
  return marks;
}

export interface Line {
  text: string;
  setText: (text: string) => void;
  line: ReadLine;
  /** Turns words that were understood back into plain text. */
  ignore: (kind: FoundWords["kind"]) => void;
  clear: () => void;
}

/** One line while it is typed, with what was understood so far. */
export function useLine(now: Date): Line {
  const [text, setText] = useState("");
  const [ignored, setIgnored] = useState<string[]>([]);
  const line = useMemo(
    () => readLine(text, now, ignored),
    [text, now, ignored],
  );
  return {
    text,
    setText,
    line,
    ignore: (kind) =>
      setIgnored((before) => [
        ...before,
        ...line.found
          .filter((words) => words.kind === kind)
          .map((words) => words.text),
      ]),
    clear: () => {
      setText("");
      setIgnored([]);
    },
  };
}
