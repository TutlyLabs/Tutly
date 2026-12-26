import {
  countBlanks,
  questionProblems,
  type Blank,
  type QuestionContent,
  type QuestionKind,
} from "@tutly/utils/papers";

import { newId } from "./test-form";

interface OptionRow {
  id: string;
  text: string;
  isRight: boolean;
}

/** Without a left side the right one is only there to mislead. */
interface PairRow {
  leftId: string;
  left: string;
  rightId: string;
  right: string;
}

/** Everything the form holds. What a kind does not need waits for another. */
export interface QuestionDraft {
  kind: QuestionKind;
  text: string;
  code: string;
  /** Of the code block, such as "python". */
  language: string;
  options: OptionRow[];
  /** One line for each blank: "last | the last one", or "9.8 ± 0.1". */
  words: string[];
  pairs: PairRow[];
  output: string;
  sample: string;
  maxWords: string;
  explanation: string;
}

const newOption = (): OptionRow => ({ id: newId(), text: "", isRight: false });
const newPair = (): PairRow => ({
  leftId: newId(),
  left: "",
  rightId: newId(),
  right: "",
});
export const oneMore = { option: newOption, pair: newPair };

export const emptyDraft = (kind: QuestionKind): QuestionDraft => ({
  kind,
  text: "",
  code: "",
  language: "",
  options: [newOption(), newOption(), newOption(), newOption()],
  words: [],
  pairs: [newPair(), newPair(), newPair()],
  output: "",
  sample: "",
  maxWords: "",
  explanation: "",
});

const CODE_AT_THE_END = /^([\s\S]*?)\n*```([^\n`]*)\n([\s\S]*?)\n?```\s*$/;
const TOLERANCE = /^(.*?\d)\s*(?:±|\+\/?-)\s*(\d*\.?\d+)$/;

const wordsOf = ({ accepted, tolerance }: Blank) =>
  tolerance === undefined
    ? accepted.join(" | ")
    : `${accepted.join(" | ")} ± ${tolerance}`;

function readWords(words: string, before?: Blank): Blank {
  const near = TOLERANCE.exec(words.trim());
  const accepted = (near?.[1] ?? words)
    .split("|")
    .map((word) => word.trim())
    .filter(Boolean);
  return {
    accepted,
    ...(near && { tolerance: Number(near[2]) }),
    ...(before?.matchCase && { matchCase: true }),
  };
}

export function draftOf(content: QuestionContent): QuestionDraft {
  const empty = emptyDraft(content.kind);
  const { text } = content;
  const draft = {
    ...empty,
    text,
    explanation: content.answer.explanation ?? "",
  };
  switch (content.kind) {
    case "SINGLE_CHOICE":
    case "MULTIPLE_CHOICE":
      return {
        ...draft,
        options: content.body.options.map((option) => ({
          ...option,
          isRight: content.answer.right.includes(option.id),
        })),
      };
    case "BLANKS":
      return { ...draft, words: content.answer.blanks.map(wordsOf) };
    case "MATCH": {
      const { left, right } = content.body;
      const { pairs } = content.answer;
      const partners = new Map(right.map((entry) => [entry.id, entry.text]));
      const used = new Set(Object.values(pairs));
      return {
        ...draft,
        pairs: [
          ...left.map(({ id, text: words }) => ({
            leftId: id,
            left: words,
            rightId: pairs[id] ?? newId(),
            right: partners.get(pairs[id] ?? "") ?? "",
          })),
          ...right
            .filter(({ id }) => !used.has(id))
            .map(({ id, text: words }) => ({
              leftId: newId(),
              left: "",
              rightId: id,
              right: words,
            })),
        ],
      };
    }
    case "OUTPUT": {
      const [, before, language, code] = CODE_AT_THE_END.exec(text) ?? [];
      return {
        ...draft,
        ...(code !== undefined && {
          text: before ?? "",
          language: language ?? "",
          code,
        }),
        output: content.answer.accepted[0] ?? "",
      };
    }
    case "TEXT":
      return {
        ...draft,
        sample: content.answer.sample ?? "",
        maxWords: content.body.maxWords ? String(content.body.maxWords) : "",
      };
  }
}

/** `before` keeps what the form does not show. */
export function contentOf(
  draft: QuestionDraft,
  before?: QuestionContent,
): QuestionContent {
  const { kind } = draft;
  const text = draft.text.trim();
  const explanation = draft.explanation.trim();
  const why = explanation ? { explanation } : {};
  switch (kind) {
    case "SINGLE_CHOICE":
    case "MULTIPLE_CHOICE": {
      const options = draft.options.filter((option) => option.text.trim());
      return {
        kind,
        text,
        body: {
          options: options.map((option) => ({
            id: option.id,
            text: option.text.trim(),
          })),
        },
        answer: {
          ...why,
          right: options.filter(({ isRight }) => isRight).map(({ id }) => id),
        },
      };
    }
    case "BLANKS": {
      const known = before?.kind === "BLANKS" ? before.answer.blanks : [];
      return {
        kind,
        text,
        body: {},
        answer: {
          ...why,
          blanks: Array.from({ length: countBlanks(text) }, (_, place) =>
            readWords(draft.words[place] ?? "", known[place]),
          ),
        },
      };
    }
    case "MATCH": {
      const rows = draft.pairs.filter(
        ({ left, right }) => left.trim() || right.trim(),
      );
      // The same words on the right are one entry with two partners.
      const rightIds = new Map<string, string>();
      for (const { right, rightId } of rows)
        if (right.trim() && !rightIds.has(right.trim()))
          rightIds.set(right.trim(), rightId);
      const asked = rows.filter(({ left }) => left.trim());
      return {
        kind,
        text,
        body: {
          left: asked.map(({ leftId, left }) => ({
            id: leftId,
            text: left.trim(),
          })),
          right: [...rightIds].map(([words, id]) => ({ id, text: words })),
        },
        answer: {
          ...why,
          pairs: Object.fromEntries(
            asked.flatMap(({ leftId, right }) => {
              const id = rightIds.get(right.trim());
              return id ? [[leftId, id]] : [];
            }),
          ),
        },
      };
    }
    case "OUTPUT": {
      const code = draft.code.replace(/^\n+|\s+$/g, "");
      const others =
        before?.kind === "OUTPUT" ? before.answer.accepted.slice(1) : [];
      return {
        kind,
        text: code
          ? `${text}\n\n\`\`\`${draft.language}\n${code}\n\`\`\``.trim()
          : text,
        body: {},
        answer: {
          ...why,
          accepted: draft.output.trim() ? [draft.output, ...others] : [],
        },
      };
    }
    case "TEXT": {
      const most = Number(draft.maxWords);
      return {
        kind,
        text,
        body:
          Number.isInteger(most) && most > 0
            ? { maxWords: Math.min(most, 5_000) }
            : {},
        answer: {
          ...why,
          ...(draft.sample.trim() && { sample: draft.sample.trim() }),
        },
      };
    }
  }
}

/** What the form says, and the content once nothing is wrong with it. */
export function readDraft(draft: QuestionDraft, before?: QuestionContent) {
  const content = contentOf(draft, before);
  const problems = questionProblems(content);
  if (content.kind === "SINGLE_CHOICE" && content.answer.right.length > 1)
    problems.push("Only one option can be right here");
  return { content, problems };
}
