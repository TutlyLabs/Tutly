import type {
  Blank,
  Option,
  QuestionContent,
  QuestionKind,
} from "../questions";
import { countBlanks, questionProblems } from "../questions";

/** What stands in a file, before anybody has decided what it means. */
export interface Draft {
  /** "Row 12" or "Line 40", as the teacher finds it. */
  where: string;
  /** The number in front of it, for a list of answers at the end. */
  number?: number;
  text: string;
  options: { text: string; isMarked?: boolean }[];
  pairs: [left: string, right: string][];
  /** Two columns that belong together as the answer says: "a-2, b-1". */
  columns?: { left: string[]; right: string[] };
  type?: string;
  answer?: string;
  explanation?: string;
  points?: string;
  subject?: string;
  topic?: string;
  difficulty?: string;
  outcome?: string;
  level?: string;
  notes?: string[];
}

export type Difficulty = "EASY" | "MEDIUM" | "HARD";

export interface NewQuestion {
  content: QuestionContent;
  /** In hundredths. */
  points?: number;
  subject?: string;
  topic?: string;
  difficulty?: Difficulty;
  outcome?: string;
  level?: string;
}

/**
 * What puts a question right: choose the right option, write the missing words,
 * make it a text that a person reads, or open it and look.
 */
export type Repair = "CHOOSE" | "WORDS" | "TEXT" | "EDIT";

export interface ImportedQuestion {
  where: string;
  /** How it begins, to find it again in the file. */
  beginning: string;
  /** Ready to be taken. `null` when something is wrong with it. */
  question: NewQuestion | null;
  /** What could be read of a question that is not ready. */
  unfinished?: NewQuestion;
  repair?: Repair;
  problems: string[];
  /** Taken, but worth a look. */
  notes: string[];
}

export interface Imported {
  questions: ImportedQuestion[];
  /** Lines that belong to no question, such as headings. */
  skipped: { where: string; text: string }[];
}

export const newDraft = (where: string, more: Partial<Draft> = {}): Draft => ({
  where,
  text: "",
  options: [],
  pairs: [],
  ...more,
});

export const plainKey = (value: string) =>
  value.toLowerCase().replace(/[^a-z]/g, "");

const KINDS: Record<string, QuestionKind | "TRUE_FALSE"> = {};
for (const [kind, names] of Object.entries({
  SINGLE_CHOICE:
    "singlechoice single onechoice oneright mcq mcqs objective choice radio singlecorrect singleselect multiplechoicesingle",
  MULTIPLE_CHOICE:
    "multiplechoice multiple several severalright msq checkbox multipleselect multiselect multiplecorrect multipleanswers",
  TRUE_FALSE: "truefalse trueorfalse tf boolean",
  BLANKS:
    "blanks blank fillintheblank fillintheblanks fillblank fillblanks fillup fillups fib numerical numeric number nat oneword shortanswer",
  MATCH: "match matching matchthefollowing",
  OUTPUT: "output predictoutput whatdoesthisprint predicttheoutput",
  TEXT: "text short long essay descriptive written shorttext subjective theory",
}))
  for (const name of names.split(" "))
    KINDS[name] = kind as QuestionKind | "TRUE_FALSE";

const DIFFICULTIES: Record<string, Difficulty> = {
  easy: "EASY",
  e: "EASY",
  simple: "EASY",
  low: "EASY",
  medium: "MEDIUM",
  m: "MEDIUM",
  moderate: "MEDIUM",
  average: "MEDIUM",
  hard: "HARD",
  h: "HARD",
  difficult: "HARD",
  high: "HARD",
};

const LETTERS = "ABCDEFGHIJ";
const tidy = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

/** "B", "(b)", "Option C", "A, C", "AC", "2", "b) pop" or the text itself. */
export function readChosen(answer: string, options: string[]): number[] | null {
  const given = answer.trim().replace(/[.;]$/, "");
  const exact = options.findIndex((option) => tidy(option) === tidy(given));
  const plain = given
    .replace(/\b(?:options?|choices?|answers?)\b/gi, " ")
    .trim();

  const withText = /^\(?([A-Ja-j]|\d)\s*[).:-]\s*(.+)$/.exec(plain);
  if (withText && !/^[\s,;&()A-Ja-j\d]*$/.test(withText[2] ?? "")) {
    const place = placeOf(withText[1] ?? "");
    return place < options.length ? [place] : null;
  }

  const tokens = /^[A-J]{2,}$/.test(plain)
    ? [...plain]
    : plain.split(/[\s,;&()/+.-]+|\band\b/i).filter(Boolean);
  const places = tokens.map((token) =>
    /^(?:[A-Ja-j]|\d{1,2})$/.test(token) ? placeOf(token) : -1,
  );
  const isListed =
    places.length > 0 &&
    places.every((place) => place >= 0 && place < options.length);
  if (exact === -1) return isListed ? [...new Set(places)] : null;
  // "2" may name the second option or be the text of another one.
  if (isListed && places.length === 1 && places[0] !== exact) return null;
  return [exact];
}

const placeOf = (token: string) =>
  /^\d+$/.test(token)
    ? Number(token) - 1
    : LETTERS.indexOf(token.toUpperCase());

/** "2", "2 marks", "½" or "0.5" in hundredths. */
export function readMarks(value: string): number | null {
  const found =
    /^(\d+)?\s*([½¼¾])?(?:(\.\d+)|\/\s*(\d+))?\s*(?:m|marks?|points?|pts?)?\.?$/i.exec(
      value.trim(),
    );
  if (!found || !value.trim()) return null;
  const [, whole, part, decimals, below] = found;
  if (!whole && !part && !decimals) return null;
  const parts: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };
  const number = below
    ? Number(whole) / Number(below)
    : Number(whole ?? 0) + (part ? parts[part]! : 0) + Number(decimals ?? 0);
  const points = Math.round(number * 100);
  return Number.isFinite(points) && points >= 0 ? points : null;
}

const asOptions = (texts: string[]): Option[] =>
  texts.map((text, index) => ({ id: String(index + 1), text: text.trim() }));

const wordsOf = (answer: string) =>
  answer
    .split(/\s*\|\s*|\s+\/\s+|\s+or\s+/i)
    .map((word) => word.trim())
    .filter(Boolean);

const TOLERANCE = /^(.*?\d)\s*(?:±|\+\/?-)\s*(\d*\.?\d+)$/;

function readBlank(answer: string): Blank {
  const near = TOLERANCE.exec(answer.trim());
  if (near) return { accepted: [near[1]!.trim()], tolerance: Number(near[2]) };
  return { accepted: wordsOf(answer) };
}

function readBlanks(answer: string, count: number): Blank[] {
  if (count === 1)
    return answer.trim()
      ? [
          TOLERANCE.test(answer.trim())
            ? readBlank(answer)
            : { accepted: answer.split(/[;\n]/).flatMap(wordsOf) },
        ]
      : [];
  const parts = [/[;\n]/, /,/].map((separator) =>
    answer
      .split(separator)
      .map((part) => part.trim().replace(/^\(?(?:[a-z]|\d|[ivx]+)\)\s*/i, ""))
      .filter(Boolean),
  );
  const fitting = parts.find((list) => list.length === count) ?? parts[0]!;
  return fitting.map(readBlank);
}

/** Dots and single underscores that people draw for a blank. */
const withBlanks = (text: string) =>
  text.replace(/(?:_ ?){3,}|\.{4,}|…{2,}|\[\s*blank\s*\]/gi, (found) =>
    found.endsWith(" ") ? "___ " : "___",
  );

const isTrueOrFalse = (answer: string) =>
  /^(?:t|f|true|false)\.?$/i.test(answer);

function kindOf(draft: Draft, answer: string): QuestionKind | "TRUE_FALSE" {
  const { options, pairs, columns, text } = draft;
  if (pairs.length > 0 || columns) return "MATCH";
  if (options.length > 0) {
    const marked = options.filter((option) => option.isMarked).length;
    const chosen = answer
      ? (readChosen(
          answer,
          options.map((option) => option.text),
        )?.length ?? 1)
      : marked;
    return chosen > 1 ? "MULTIPLE_CHOICE" : "SINGLE_CHOICE";
  }
  if (countBlanks(withBlanks(text)) > 0) return "BLANKS";
  if (isTrueOrFalse(answer)) return "TRUE_FALSE";
  if (text.includes("```") && answer) return "OUTPUT";
  const isShort = answer.length <= 60 && answer.split(/\s+/).length <= 5;
  return answer && isShort ? "BLANKS" : "TEXT";
}

/** The answer of two columns: "a-2, b-1" or "2, 1". */
function readPairs(
  { left, right }: NonNullable<Draft["columns"]>,
  answer: string,
) {
  const pairs: Record<string, string> = {};
  const named = [
    ...answer.matchAll(
      /([a-h])\s*[)\].]?\s*(?:-+>?|–|—|=|:|→|\s)\s*\(?\[?(\d{1,2}|[ivx]+|[p-z])\b/gi,
    ),
  ];
  const placeRight = (name: string) => {
    if (/^\d+$/.test(name)) return Number(name);
    const roman = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];
    const at = roman.indexOf(name.toLowerCase());
    return at >= 0 ? at + 1 : name.toLowerCase().charCodeAt(0) - 111;
  };
  if (named.length > 0)
    for (const [, a = "", b = ""] of named)
      pairs[String(LETTERS.indexOf(a.toUpperCase()) + 1)] = String(
        placeRight(b),
      );
  else
    answer
      .split(/[\s,;]+/)
      .filter((part) => /^\d+$/.test(part))
      .forEach((part, index) => (pairs[String(index + 1)] = part));
  return { left: asOptions(left), right: asOptions(right), pairs };
}

function readContent(
  draft: Draft,
  kind: QuestionKind | "TRUE_FALSE",
  answer: string,
  problems: string[],
): QuestionContent {
  const text = draft.text.trim();
  const explanation = draft.explanation?.trim();
  const why = explanation ? { explanation } : {};

  switch (kind) {
    case "TRUE_FALSE": {
      const isTrue = /^t/i.test(answer);
      if (!isTrueOrFalse(answer))
        problems.push("The answer has to be true or false");
      return {
        kind: "SINGLE_CHOICE",
        text,
        body: { options: asOptions(["True", "False"]) },
        answer: { ...why, right: [isTrue ? "1" : "2"] },
      };
    }
    case "SINGLE_CHOICE":
    case "MULTIPLE_CHOICE": {
      const options = asOptions(draft.options.map((option) => option.text));
      const marked = draft.options.flatMap((option, index) =>
        option.isMarked ? [index] : [],
      );
      const chosen = answer
        ? readChosen(
            answer,
            options.map((option) => option.text),
          )
        : marked;
      if (!chosen)
        problems.push(`The answer "${answer}" is not one of the options`);
      return {
        kind,
        text,
        body: { options },
        answer: {
          ...why,
          right: (chosen ?? []).map((place) => String(place + 1)),
        },
      };
    }
    case "MATCH": {
      const { left, right, pairs } = draft.columns
        ? readPairs(draft.columns, answer)
        : {
            left: asOptions(draft.pairs.map((pair) => pair[0])),
            right: asOptions(draft.pairs.map((pair) => pair[1])),
            pairs: Object.fromEntries(
              draft.pairs.map((_, index) => [
                String(index + 1),
                String(index + 1),
              ]),
            ),
          };
      return {
        kind: "MATCH",
        text: text || "Match the following",
        body: { left, right },
        answer: { ...why, pairs },
      };
    }
    case "BLANKS": {
      const written = withBlanks(text);
      const count = countBlanks(written);
      const asked = count === 0 && text ? `${written}\n\n___` : written;
      return {
        kind,
        text: asked,
        body: {},
        answer: { ...why, blanks: readBlanks(answer, Math.max(1, count)) },
      };
    }
    case "OUTPUT":
      return {
        kind,
        text,
        body: {},
        answer: { ...why, accepted: answer ? [answer] : [] },
      };
    case "TEXT":
      return {
        kind,
        text,
        body: {},
        answer: { ...why, ...(answer && { sample: answer }) },
      };
  }
}

const LEVEL = /^(?:b?t?l|k|level)?\s*-?\s*([1-6])$/i;
const LEVEL_WORDS = [
  "remember",
  "understand",
  "apply",
  "analy",
  "evaluat",
  "creat",
];

/** "Level" is a difficulty for some teachers and a thinking level for others. */
function readLevels(
  { difficulty = "", level = "" }: Draft,
  problems: string[],
) {
  const result: Pick<NewQuestion, "difficulty" | "level"> = {};
  for (const value of [difficulty.trim(), level.trim()]) {
    if (!value) continue;
    const known = DIFFICULTIES[plainKey(value)];
    const number = LEVEL.exec(value)?.[1];
    const word = LEVEL_WORDS.findIndex((start) =>
      value.toLowerCase().startsWith(start),
    );
    if (known) result.difficulty = known;
    else if (number) result.level = `L${number}`;
    else if (word >= 0) result.level = `L${word + 1}`;
    else
      problems.push(`Unknown difficulty "${value}". Use easy, medium or hard`);
  }
  return result;
}

/** Decides what a draft means, and says what is wrong in the teacher's words. */
export function toQuestion(draft: Draft): ImportedQuestion {
  const problems: string[] = [];
  const notes = [...(draft.notes ?? [])];
  const answer = draft.answer?.trim() ?? "";
  const { type = "" } = draft;

  const named = KINDS[plainKey(type)];
  if (type.trim() && !named)
    problems.push(
      `Unknown type "${type.trim()}". Leave it empty, then it is found from the question`,
    );
  let kind = named ?? kindOf(draft, answer);
  // Many lists call everything with options "MCQ", also with two right ones.
  if (kind === "SINGLE_CHOICE" && draft.options.length > 0)
    if (kindOf(draft, answer) === "MULTIPLE_CHOICE") kind = "MULTIPLE_CHOICE";
  if (kind === "SINGLE_CHOICE" && draft.options.length === 0)
    if (isTrueOrFalse(answer)) kind = "TRUE_FALSE";

  const content = readContent(draft, kind, answer, problems);
  const known = problems.some((problem) => problem.startsWith("The answer"));
  problems.push(
    ...questionProblems(content).filter(
      (problem) => !(known && problem === "No right answer is given"),
    ),
  );
  if (content.kind === "TEXT") notes.push("You will have to read the answers");

  const points = draft.points?.trim() ? readMarks(draft.points) : undefined;
  if (points === null)
    problems.push(`"${draft.points?.trim()}" is not a number of marks`);
  const levels = readLevels(draft, problems);
  const extras = {
    subject: draft.subject?.trim(),
    topic: draft.topic?.trim(),
    outcome: draft.outcome?.trim().toUpperCase().replace(/\s+/g, ""),
  };
  const question: NewQuestion = {
    content,
    ...(points ? { points } : {}),
    ...Object.fromEntries(Object.entries(extras).filter(([, value]) => value)),
    ...levels,
  };
  return {
    where: draft.where,
    beginning: (draft.text || draft.options[0]?.text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120),
    ...(problems.length > 0
      ? {
          question: null,
          unfinished: question,
          repair: repairOf(question.content, problems),
        }
      : { question }),
    problems,
    notes,
  };
}

/** One thing to do, if one thing is enough. */
export function repairOf(content: QuestionContent, problems: string[]): Repair {
  if ("options" in content.body && content.body.options.length === 0)
    return content.text.trim() ? "TEXT" : "EDIT";
  if (problems.length > 1) return "EDIT";
  const [problem = ""] = problems;
  const isAnswer = /answer|output is missing/i.test(problem);
  if (!isAnswer) return "EDIT";
  if ("options" in content.body) return "CHOOSE";
  return content.kind === "BLANKS" || content.kind === "OUTPUT"
    ? "WORDS"
    : "EDIT";
}

/** Again ready or not, after the teacher has changed something. */
export function checkAgain(
  item: ImportedQuestion,
  changed: NewQuestion,
): ImportedQuestion {
  const problems = questionProblems(changed.content);
  const { where, beginning, notes } = item;
  return problems.length > 0
    ? {
        where,
        beginning,
        notes,
        question: null,
        unfinished: changed,
        repair: repairOf(changed.content, problems),
        problems,
      }
    : { where, beginning, notes, question: changed, problems };
}

/** A question whose options are missing becomes a text to read. */
export const asText = ({ content, ...rest }: NewQuestion): NewQuestion => ({
  ...rest,
  content: {
    kind: "TEXT",
    text: content.text,
    body: {},
    answer: content.answer.explanation
      ? { sample: content.answer.explanation }
      : {},
  },
});
