import type { Option, QuestionContent } from "./questions";
import { namesALetter, staysLast } from "./questions";

/**
 * All marks are whole hundredths: 50 is half a mark. Only the total that other
 * pages add up is rounded, see `roundedMark`.
 */
export interface PaperItem {
  id: string;
  /** One of the two. */
  question?: string;
  exercise?: string;
  points: number;
}

export interface PaperPart {
  id: string;
  title?: string;
  items: PaperItem[];
  /** So many are picked for each student. Then all have the same marks. */
  pick?: number;
  /** Taken away for a wrong choice. Nothing is taken for an empty answer. */
  wrong?: number;
}

/** What the page notices or stops. A person decides what it means. */
export interface Watch {
  leaving: boolean;
  fullScreen: boolean;
  noPaste: boolean;
  oneDevice: boolean;
  /** Address ranges like "10.4.0.0/16". Empty: any network. */
  networks: string[];
}

/** For somebody who needs it. Only staff see this. */
export interface Needs {
  extraMinutes?: number;
  /** A screen reader can look like leaving the window. */
  ignoreLeaving?: boolean;
}

export interface Paper {
  parts: PaperPart[];
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  /** Several right answers: only all of them, or a share for each. */
  severalRight: "all" | "share";
  /** What a hand-in of code shows while the test is being written. */
  exerciseResults: "all" | "visible" | "none";
  watch: Watch;
  needs: Record<string, Needs>;
  /** Usernames, for those who missed the first one. Without it: everybody. */
  only?: string[];
  /** When a draft is meant to open. */
  wantedAt?: string;
  /** Right options that were corrected for this test only, by question. */
  corrections?: Record<string, string[]>;
  /** Questions whose answer a teacher has checked and kept. */
  checked?: string[];
  marksShownAt?: string;
  answersShownAt?: string;
}

export const EMPTY_PAPER: Paper = {
  parts: [],
  shuffleQuestions: true,
  shuffleOptions: true,
  severalRight: "all",
  exerciseResults: "visible",
  watch: {
    leaving: true,
    fullScreen: false,
    noPaste: false,
    oneDevice: false,
    networks: [],
  },
  needs: {},
};

export const PAPER_LIMITS = {
  parts: 20,
  items: 300,
  points: 100_00,
  minutes: 10 * 60,
} as const;

/** What one student sees, in their order. Kept with their work. */
export interface DrawnQuestion {
  item: string;
  part: string;
  question?: string;
  exercise?: string;
  points: number;
  wrong?: number;
  /** Ids in the order shown: options, or the right side of a match. */
  order?: string[];
  left?: string[];
}

const itemsShown = (part: PaperPart) =>
  Math.min(part.pick ?? part.items.length, part.items.length);

export const questionCount = (paper: Pick<Paper, "parts">) =>
  paper.parts.reduce((sum, part) => sum + itemsShown(part), 0);

export const fullMarks = (paper: Pick<Paper, "parts">) =>
  paper.parts.reduce(
    (sum, part) =>
      sum +
      (part.pick === undefined
        ? part.items.reduce((marks, item) => marks + item.points, 0)
        : itemsShown(part) * (part.items[0]?.points ?? 0)),
    0,
  );

/** What keeps a paper from being given, in words for the teacher. */
export function paperProblems(paper: Paper): string[] {
  const problems: string[] = [];
  const items = paper.parts.flatMap((part) => part.items);
  if (items.length === 0) problems.push("The test has no questions yet");
  if (items.length > PAPER_LIMITS.items)
    problems.push(`At most ${PAPER_LIMITS.items} questions are possible`);
  if (new Set(items.map((item) => item.id)).size !== items.length)
    problems.push("Two questions of the paper have the same id");
  const sources = items.map((item) => item.question ?? item.exercise);
  if (new Set(sources).size !== sources.length)
    problems.push("The same question is in the paper twice");

  paper.parts.forEach((part, index) => {
    const name = part.title?.trim() || `Part ${index + 1}`;
    if (part.items.some((item) => item.points <= 0))
      problems.push(`${name}: a question has no marks`);
    if (part.pick === undefined) return;
    if (part.pick < 1 || part.pick > part.items.length)
      problems.push(
        `${name}: picks ${part.pick} questions, but has ${part.items.length}`,
      );
    if (new Set(part.items.map((item) => item.points)).size > 1)
      problems.push(
        `${name}: questions that are picked at random need the same marks`,
      );
  });
  return problems;
}

/** A number from 0 up to, but not including, 1. */
export type Random = () => number;

export function shuffled<T>(list: readonly T[], random: Random): T[] {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

const idsOf = (options: Option[]) => options.map((option) => option.id);

function orderOf(
  question: Pick<QuestionContent, "kind" | "body">,
  shuffle: boolean,
  random: Random,
): Pick<DrawnQuestion, "order" | "left"> {
  const { body } = question;
  if ("options" in body) {
    const { options } = body;
    if (!shuffle || options.some(namesALetter))
      return { order: idsOf(options) };
    return {
      order: idsOf([
        ...shuffled(
          options.filter((option) => !staysLast(option)),
          random,
        ),
        ...options.filter(staysLast),
      ]),
    };
  }
  if ("left" in body) {
    // In the order of the teacher the partners would stand side by side.
    return {
      left: idsOf(body.left),
      order: idsOf(shuffled(body.right, random)),
    };
  }
  return {};
}

/** Picks and orders the questions for one student. Parts keep their order. */
export function drawPaper(
  paper: Paper,
  questions: ReadonlyMap<string, Pick<QuestionContent, "kind" | "body">>,
  random: Random,
): DrawnQuestion[] {
  return paper.parts.flatMap((part) => {
    const places = part.items.map((_, index) => index);
    const mixed = shuffled(places, random).slice(0, itemsShown(part));
    const chosen = paper.shuffleQuestions ? mixed : mixed.sort((a, b) => a - b);
    return chosen.flatMap((place): DrawnQuestion[] => {
      const { id, question, exercise, points } = part.items[place]!;
      const base = {
        item: id,
        part: part.id,
        points,
        ...(part.wrong && { wrong: part.wrong }),
      };
      if (exercise) return [{ ...base, exercise }];
      const content = question && questions.get(question);
      if (!content) return [];
      return [
        {
          ...base,
          question,
          ...orderOf(content, paper.shuffleOptions, random),
        },
      ];
    });
  });
}
