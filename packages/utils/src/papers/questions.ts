export const QUESTION_KINDS = [
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "BLANKS",
  "MATCH",
  "OUTPUT",
  "TEXT",
] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

/** The id stays on the server; a student answers with the place of an option. */
export interface Option {
  id: string;
  text: string;
}

export interface Blank {
  accepted: string[];
  /** How far a number may be off. */
  tolerance?: number;
  matchCase?: boolean;
}

interface Explained {
  explanation?: string;
}

interface Choice<K> {
  kind: K;
  body: { options: Option[] };
  /** Of a single choice with several, each one alone is right. */
  answer: Explained & { right: string[] };
}

/**
 * `text` is Markdown. A blank is written as three underscores or more, and the
 * code of an `OUTPUT` question stands in a code block.
 */
export type QuestionContent = { text: string } & (
  | Choice<"SINGLE_CHOICE">
  | Choice<"MULTIPLE_CHOICE">
  | {
      kind: "BLANKS";
      body: Record<string, never>;
      answer: Explained & { blanks: Blank[] };
    }
  | {
      kind: "MATCH";
      /** The right side may have more entries than the left. */
      body: { left: Option[]; right: Option[] };
      answer: Explained & { pairs: Record<string, string> };
    }
  | {
      kind: "OUTPUT";
      body: Record<string, never>;
      answer: Explained & { accepted: string[] };
    }
  | {
      kind: "TEXT";
      body: { maxWords?: number };
      answer: Explained & { sample?: string };
    }
);

export type ContentOf<K extends QuestionKind> = Extract<
  QuestionContent,
  { kind: K }
>;

const BLANK = /_{3,}/g;
const CODE_BLOCK = /```[^\n]*\n[\s\S]*?```/g;

/** The text between the blanks. Underscores in code are not blanks. */
export function splitAtBlanks(text: string): string[] {
  const pieces = [""];
  const addText = (part: string) => {
    const [first = "", ...rest] = part.split(BLANK);
    pieces[pieces.length - 1] += first;
    pieces.push(...rest);
  };
  let from = 0;
  for (const block of text.matchAll(CODE_BLOCK)) {
    addText(text.slice(from, block.index));
    pieces[pieces.length - 1] += block[0];
    from = block.index + block[0].length;
  }
  addText(text.slice(from));
  return pieces;
}

export const countBlanks = (text: string) => splitAtBlanks(text).length - 1;

/** "Both A and B" only makes sense while the options keep their order. */
const NAMES_A_LETTER = new RegExp(
  [
    /\b(?:options?|answers?|choices?)\s+\(?[A-H]\b/,
    /\b(?:both|neither|only)\s+\(?[A-H]\)?(?:\s+(?:and|or|nor)\s+\(?[A-H]\b|\s*\)?\.?$)/,
    /^\(?[A-H]\)?(?:\s*(?:,|&|and|or)\s*\(?[A-H]\)?)+\.?$/,
  ]
    .map((pattern) => pattern.source)
    .join("|"),
);
const lowerFirst = (text: string) =>
  text.trim().replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase());

export const namesALetter = (option: { text: string }) =>
  NAMES_A_LETTER.test(lowerFirst(option.text));

/** "All of the above" reads wrong anywhere but at the end. */
export const staysLast = (option: { text: string }) =>
  /^(?:all|any|none|both|neither|some) of (?:the|these|them)\b/i.test(
    option.text.trim(),
  );

export const QUESTION_LIMITS = {
  text: 10_000,
  option: 2_000,
  explanation: 5_000,
  options: 10,
  pairs: 15,
  blanks: 20,
  accepted: 20,
} as const;

const hasDoubles = (texts: string[]) =>
  new Set(texts.map((text) => text.trim())).size !== texts.length;

function optionProblems(options: Option[], things: string, most: number) {
  const problems: string[] = [];
  if (options.length < 2) problems.push(`At least two ${things} are needed`);
  if (options.length > most)
    problems.push(`At most ${most} ${things} are possible`);
  if (options.some(({ text }) => !text.trim()))
    problems.push(`One of the ${things} is empty`);
  if (options.some(({ text }) => text.length > QUESTION_LIMITS.option))
    problems.push(
      `One of the ${things} is longer than ${QUESTION_LIMITS.option} letters`,
    );
  if (new Set(options.map(({ id }) => id)).size !== options.length)
    problems.push(`Two of the ${things} have the same id`);
  return problems;
}

/** What is wrong with a question, in words for the teacher who wrote it. */
export function questionProblems(question: QuestionContent): string[] {
  const { text, answer } = question;
  const problems: string[] = [];
  if (!text.trim()) problems.push("The question is empty");
  if (text.length > QUESTION_LIMITS.text)
    problems.push(
      `The question is longer than ${QUESTION_LIMITS.text} letters`,
    );
  if ((answer.explanation?.length ?? 0) > QUESTION_LIMITS.explanation)
    problems.push(
      `The explanation is longer than ${QUESTION_LIMITS.explanation} letters`,
    );

  switch (question.kind) {
    case "SINGLE_CHOICE":
    case "MULTIPLE_CHOICE": {
      const { options } = question.body;
      const { right } = question.answer;
      problems.push(
        ...optionProblems(options, "options", QUESTION_LIMITS.options),
      );
      if (hasDoubles(options.map((option) => option.text)))
        problems.push("Two options are the same");
      if (right.length === 0) problems.push("No right answer is given");
      else if (right.some((id) => !options.some((option) => option.id === id)))
        problems.push("The right answer is not one of the options");
      break;
    }
    case "BLANKS": {
      const { blanks } = question.answer;
      const inText = countBlanks(text);
      if (inText === 0)
        problems.push("There is no blank in the text. Write it as ___");
      else if (inText > QUESTION_LIMITS.blanks)
        problems.push(`At most ${QUESTION_LIMITS.blanks} blanks are possible`);
      else if (inText !== blanks.length)
        problems.push(
          `The text has ${inText} ${inText === 1 ? "blank" : "blanks"}, but there ${blanks.length === 1 ? "is 1 answer" : `are ${blanks.length} answers`}`,
        );
      if (blanks.some((blank) => !blank.accepted.some((word) => word.trim())))
        problems.push("A blank has no right answer");
      break;
    }
    case "MATCH": {
      const { left, right } = question.body;
      const { pairs } = question.answer;
      problems.push(
        ...optionProblems(left, "entries on the left", QUESTION_LIMITS.pairs),
        ...optionProblems(right, "entries on the right", QUESTION_LIMITS.pairs),
      );
      if (left.some(({ id }) => !right.some((entry) => entry.id === pairs[id])))
        problems.push("An entry on the left has no partner");
      if (hasDoubles(right.map((entry) => entry.text)))
        problems.push("Two entries on the right are the same");
      break;
    }
    case "OUTPUT":
      if (!text.includes("```"))
        problems.push("The code is missing. Put it between lines of ```");
      if (!question.answer.accepted.some((output) => output.trim()))
        problems.push("The right output is missing");
      break;
    case "TEXT":
      break;
  }
  return problems;
}

const tidy = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

/** Equal for questions that ask the same, whatever the order of the options. */
function signatureOf(question: QuestionContent): string {
  const { body } = question;
  const parts =
    "options" in body
      ? body.options.map((option) => tidy(option.text)).sort()
      : "left" in body
        ? [...body.left, ...body.right].map((entry) => tidy(entry.text)).sort()
        : [];
  return JSON.stringify([question.kind, tidy(question.text), ...parts]);
}

/** A short name for a question, to find the same one again in a large bank. */
export function fingerprintOf(question: QuestionContent): string {
  const text = signatureOf(question);
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a =
    Math.imul(a ^ (a >>> 16), 2246822507) ^
    Math.imul(b ^ (b >>> 13), 3266489909);
  b =
    Math.imul(b ^ (b >>> 16), 2246822507) ^
    Math.imul(a ^ (a >>> 13), 3266489909);
  const hex = (part: number) => (part >>> 0).toString(16).padStart(8, "0");
  return hex(a) + hex(b);
}
