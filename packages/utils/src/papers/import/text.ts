import type { Draft, Imported } from "./draft";
import { newDraft, toQuestion } from "./draft";

const LABELS: Record<string, keyof Draft> = {};
for (const [field, names] of Object.entries({
  type: "type|question type",
  topic: "topic|unit|module|chapter",
  subject: "subject|course",
  difficulty: "difficulty",
  level: "level|bl|btl",
  outcome: "co|course outcome|outcome",
  points: "marks?|points?",
  answer:
    "answers?|ans|correct answers?|right answers?|correct options?|key|output",
  explanation: "explanation|why|reason|solution|sol|feedback|rationale",
}))
  for (const name of names.split("|"))
    LABELS[name.replace("?", "")] = field as keyof Draft;

const label = new RegExp(
  `^\\s*(?:\\*\\*)?(${Object.keys(LABELS)
    .map((name) => name.replace(/s$/, "s?"))
    .sort((a, b) => b.length - a.length)
    .join("|")})\\s*(?:\\*\\*)?\\s*[:=–-]+\\s*(.*)$`,
  "i",
);
const fieldOf = (name: string) => {
  const key = name.toLowerCase().trim();
  return LABELS[key] ?? LABELS[`${key}s`] ?? LABELS[key.replace(/s$/, "")];
};

const NUMBERED =
  /^\s*(?:\*\*)?(Q(?:uestion|ues|n|\.)?\s*(?:no)?\.?\s*)?\(?(\d{1,3})\s*(?:[.):]|\s[-–]\s)+\s*(.+)$/i;
/** "Q: Which ...", without a number. */
const ASKED = /^\s*(?:Q|Question)\s*(?::|\.\s)\s*(.+)$/i;
const OPTION =
  /^\s{0,80}(?:([*✓✔])\s{0,8})?(?:\(([A-Ja-j])\)|([A-Ja-j])\s*[.):\]])\s*(.+?)\s*([*✓✔]?)$/;
const NUMBER_OPTION =
  /^\s{0,80}(?:([*✓✔])\s{0,8})?\(?([1-9])\s*[.)]\s*(.+?)\s*([*✓✔]?)$/;
const TWO_COLUMNS =
  /^\s*\(?([a-hA-H])\s*[.)\]]\s*(.+?)(?:\t+|\s{2,}|\s*\|\s*)\(?([1-9]|i{1,3}|iv|v|vi{0,3}|[p-wP-W])\s*[.)\]]\s*(.+?)\s*$/;
const PAIR = /^\s*(?:[-•*]\s+)?(.+?)\s*(?:=>|->|→|=)\s*(.+?)\s*$/;
const HEADING =
  /^\s*(?:part|section|group)\s*[-–:]?\s*(?:[A-Z]|[IVX]+|\d+)\b.{0,60}$|^\s*(?:answer|attempt|write)\s+(?:all|any)\b.*$|^\s*(?:time|max(?:imum)?\.?\s*marks|total\s*marks|note|instructions?|date|name|roll\s*(?:no|number)|class|semester)\s*[:.-].*$/i;
const TOPIC =
  /^\s*(?:unit|module|chapter|topic)\s*[-–:]?\s*(?:[IVX]+|\d+)\b.{0,80}$/i;
const KEY_TITLE =
  /^\s*(?:answer\s*keys?|answers?|keys?|solutions?)\s*[:.-]*\s*$/i;
const KEY_ENTRY =
  /\(?(\d{1,3})\s*[.):=–-]*\s*\(?([A-Ja-j](?:\s*(?:,|&|and)\s*[A-Ja-j])*)\)?(?=[\s,;.]|$)/g;
const FENCE = /^\s*```/;
const INLINE_ANSWER =
  /\s*[([{]?\s*(?:ans(?:wer)?|correct answer)\s*[:=.-]+\s*([^\])}]+?)\s*[\])}]?\s*$/i;

const CODE =
  /[;{}]\s*$|^\s*(?:#include|#define|import\s+\w|from\s+\w+\s+import|using\s+namespace|public\s|private\s|static\s|void\s|int\s+\w|char\s+\w|float\s+\w|double\s+\w|String\s+\w|return\b|printf|cout|cin|System\.|console\.|print\s*\(|def\s+\w|class\s+\w|for\s*\(|while\s*\(|if\s*\(|for\s+\w+\s+in\s|while\s.+:$|if\s.+:$|else\s*:|var\s|let\s|const\s|SELECT\s|INSERT\s|CREATE\s|UPDATE\s)|^\s*\w+(?:\[[^\]]*\])?\s*[-+*/]?=\s*[^=].*$|^\s*\w[\w.]*\(.*\)\s*$/;

/** Puts lines that look like code into a code block, with their spaces. */
function joinText(lines: string[]): string {
  const result: string[] = [];
  let code: string[] = [];
  let isFenced = false;
  const endCode = () => {
    if (code.length > 0) result.push("```", ...code, "```");
    code = [];
  };
  for (const line of lines) {
    if (FENCE.test(line)) {
      endCode();
      isFenced = !isFenced;
      result.push(line.trim());
    } else if (isFenced) result.push(line);
    else if (CODE.test(line) || (code.length > 0 && /^\s{2,}\S/.test(line)))
      code.push(line);
    else {
      endCode();
      if (line.trim()) result.push(line.trim());
    }
  }
  endCode();
  return result.join("\n");
}

const TAG =
  /^(?:(?:(\d+(?:\.\d+)?|[½¼¾])\s*(?:m|marks?|points?))|(co\s*-?\s*\d)|((?:b?t?l|k)\s*-?\s*\d)|(p[os]o?\s*-?\s*\d))$/i;

/** "[2M]", "(CO1, L2)" at the end of a question. */
function takeTags(text: string): { text: string; tags: Partial<Draft> } {
  const tags: Partial<Draft> = {};
  let rest = text;
  for (;;) {
    const found = /\s*[([]([^()[\]]{1,40})[)\]]\s*\.?$/.exec(rest);
    const parts = found?.[1]
      ?.split(/[,;/]\s*|\s{2,}/)
      .map((part) => part.trim());
    if (!found || !parts?.every((part) => TAG.test(part))) break;
    for (const part of parts) {
      const [, marks, outcome, level] = TAG.exec(part)!;
      if (marks) tags.points = marks;
      if (outcome) tags.outcome = outcome;
      if (level) tags.level = level;
    }
    rest = rest.slice(0, found.index);
  }
  return { text: rest, tags };
}

/** "a) push  b) pop  c) peek" on one line. */
function inlineOptions(line: string): string[] | null {
  const marks = [
    ...line.matchAll(/(?:^|\s)(?:\(([A-Ja-j])\)|([A-Ja-j])[.)])\s*(?=\S)/g),
  ].map((found) => ({
    letter: (found[1] ?? found[2] ?? "").toLowerCase(),
    from: found.index,
    to: found.index + found[0].length,
  }));
  const inOrder = marks.filter(
    (mark, index) => mark.letter.charCodeAt(0) - 97 === index,
  );
  if (inOrder.length < 2 || inOrder.length !== marks.length) return null;
  if (line.slice(0, marks[0]!.from).trim()) return null;
  return marks.map(({ to }, index) =>
    line.slice(to, marks[index + 1]?.from ?? line.length).trim(),
  );
}

/** A list of answers at the end: "1-a 2-c 3-b". Taken out of the lines. */
function takeKey(lines: string[]): Map<number, string> {
  const key = new Map<number, string>();
  const isKeyLine = (line: string) =>
    line.trim() !== "" &&
    line.replace(KEY_ENTRY, "").replace(/[\s,;.|]/g, "") === "";
  for (let from = lines.length - 1; from > 0; from--) {
    const title = lines[from]!;
    const sameLine =
      /^\s*(?:answer\s*keys?|answers|keys?)\s*[:.-]+\s*(.+)$/i.exec(title)?.[1];
    if (!KEY_TITLE.test(title) && !sameLine) continue;
    const rest = lines.slice(from + 1).filter((line) => line.trim());
    const all = sameLine ? [sameLine, ...rest] : rest;
    if (all.length === 0 || !all.every(isKeyLine)) continue;
    for (const line of all)
      for (const [, number = "", letters = ""] of line.matchAll(KEY_ENTRY))
        key.set(Number(number), letters);
    if (key.size < 2) {
      key.clear();
      continue;
    }
    lines.length = from;
    break;
  }
  return key;
}

/**
 * A question without a number: its options or its answer follow without an
 * empty line between them.
 */
function beginsQuestion(lines: string[], from: number): boolean {
  for (let index = from + 1; index < lines.length; index++) {
    const line = lines[index]!;
    if (!line.trim() || NUMBERED.test(line)) return false;
    const option = OPTION.exec(line);
    const letter = (option?.[2] ?? option?.[3] ?? "").toLowerCase();
    if (letter === "a" || inlineOptions(line)) return true;
    if (fieldOf(label.exec(line)?.[1] ?? "") === "answer") return true;
  }
  return false;
}

type Into = "text" | "option" | "answer" | "explanation";

/**
 * Questions as people type them or copy them from a document, with numbers or
 * "Q:", options below or on one line, the answer below, behind, marked with a
 * star, or in a list at the end.
 */
export function readText(content: string): Imported {
  const lines = content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .split("\n")
    // Lists of some programs: a number or letter, a tab, the text.
    .map((line) =>
      line.replace(
        /^\s{0,80}(?:([*✓✔])\s{0,8})?(\d{1,3}|[A-Ja-j])\t+(?=\S)/,
        (_, star: string | undefined, mark: string) => `${star ?? ""}${mark}. `,
      ),
    );
  const key = takeKey(lines);
  const drafts: Draft[] = [];
  const skipped: Imported["skipped"] = [];
  let topic: string | undefined;
  let draft: Draft | null = null;
  let textLines: string[] = [];
  let into: Into = "text";
  let isFenced = false;
  let numberOptions = false;
  let isAfterGap = true;

  const finish = () => {
    if (draft) {
      const { text, tags } = takeTags(joinText(textLines));
      const inline = draft.answer ? null : INLINE_ANSWER.exec(text);
      Object.assign(draft, { ...tags, ...clean(draft) });
      draft.text = inline ? text.slice(0, inline.index).trim() : text;
      if (inline) draft.answer = inline[1];
      if (!draft.answer && draft.number !== undefined)
        draft.answer = key.get(draft.number);
      drafts.push(draft);
    }
    draft = null;
    textLines = [];
    into = "text";
    numberOptions = false;
  };
  const start = (index: number, text: string, number?: number) => {
    finish();
    draft = newDraft(`Line ${index + 1}`, { number, topic });
    textLines = [text];
  };

  lines.forEach((line, index) => {
    const current = draft as Draft | null;
    if (FENCE.test(line) || isFenced) {
      if (FENCE.test(line)) isFenced = !isFenced;
      if (!current) skipped.push({ where: `Line ${index + 1}`, text: line });
      else if (into === "answer") current.answer += `\n${line}`;
      else if (into === "explanation") current.explanation += `\n${line}`;
      else textLines.push(line);
      return;
    }
    const isNewBlock = isAfterGap;
    isAfterGap = !line.trim();
    if (!line.trim()) {
      if (
        into === "text" &&
        current &&
        textLines.some((text) => CODE.test(text))
      )
        textLines.push("");
      return;
    }
    const isAnswered = Boolean(
      current &&
        (current.answer ||
          current.explanation ||
          current.options.some((option) => option.isMarked)),
    );
    const hasEnded = !current || isAnswered || current.options.length > 1;

    if (hasEnded && TOPIC.test(line) && !OPTION.test(line)) {
      finish();
      topic = line.trim().replace(/\s*[:–-]\s*$/, "");
      return;
    }
    if (HEADING.test(line) && (!current || hasEnded)) {
      finish();
      skipped.push({ where: `Line ${index + 1}`, text: line.trim() });
      return;
    }

    const labelled = label.exec(line);
    const field = labelled ? fieldOf(labelled[1]!) : undefined;
    if (field && !(field === "answer" && !current)) {
      const value = labelled?.[2]?.trim() ?? "";
      if (field === "topic" && hasEnded) {
        finish();
        topic = value;
      } else if (current) {
        Object.assign(current, { [field]: value });
        into = field === "answer" || field === "explanation" ? field : "text";
      } else skipped.push({ where: `Line ${index + 1}`, text: line.trim() });
      return;
    }

    if (current && into !== "explanation") {
      const two = TWO_COLUMNS.exec(line);
      if (two) {
        current.columns ??= { left: [], right: [] };
        current.columns.left.push(two[2]!);
        current.columns.right.push(two[4]!);
        return;
      }
      const several = inlineOptions(line);
      if (several && current.options.length === 0) {
        current.options = several.map((text) => ({
          text: text.replace(/^\*|\*$/g, "").trim(),
          isMarked: /^\*|\*$/.test(text),
        }));
        into = "option";
        return;
      }
      const option = OPTION.exec(line);
      const letter = (option?.[2] ?? option?.[3] ?? "").toLowerCase();
      if (
        option &&
        letter.charCodeAt(0) - 97 === current.options.length &&
        !current.answer
      ) {
        const text = option[4]!.replace(/^[*✓✔]\s*/, "");
        current.options.push({
          text,
          isMarked: Boolean(option[1] || option[5]) || text !== option[4],
        });
        into = "option";
        return;
      }
      const byNumber = NUMBER_OPTION.exec(line);
      const isNext = Number(byNumber?.[2]) === current.options.length + 1;
      if (
        byNumber &&
        isNext &&
        !current.answer &&
        (current.options.length === 0 || numberOptions) &&
        !/^\s*Q/i.test(line)
      ) {
        numberOptions = true;
        current.options.push({
          text: byNumber[3]!,
          isMarked: Boolean(byNumber[1] || byNumber[4]),
        });
        into = "option";
        return;
      }
      const pair = PAIR.exec(line);
      const isMatch =
        /^match/i.test(current.type ?? "") ||
        /^\s*match\b/i.test(textLines[0] ?? "");
      if (pair && isMatch) {
        current.pairs.push([
          pair[1]!.replace(/^\(?[a-h0-9][.)]\s+/i, ""),
          pair[2]!,
        ]);
        return;
      }
    }

    const numbered = NUMBERED.exec(line);
    if (numbered) {
      const number = Number(numbered[2]);
      const isFollowing =
        current?.number === undefined || number === current.number + 1;
      if (numbered[1] || hasEnded || isFollowing) {
        start(index, numbered[3]!, number);
        return;
      }
    }
    const asked = ASKED.exec(line);
    if (asked) {
      start(index, asked[1]!);
      return;
    }

    if (isNewBlock && hasEnded && beginsQuestion(lines, index)) {
      start(index, line.trim());
      return;
    }
    if (!current)
      skipped.push({ where: `Line ${index + 1}`, text: line.trim() });
    else if (into === "option") {
      const last = current.options[current.options.length - 1];
      if (last) last.text += ` ${line.trim()}`;
    } else if (into === "answer") current.answer += `\n${line.trimEnd()}`;
    else if (into === "explanation")
      current.explanation += `\n${line.trimEnd()}`;
    else textLines.push(line);
  });
  finish();
  return { questions: drafts.map(toQuestion), skipped };
}

const clean = (draft: Draft): Partial<Draft> =>
  Object.fromEntries(
    Object.entries(draft).filter(([, value]) => value !== undefined),
  );
