export interface Exchange {
  id: number;
  question: string;
  /** Not there while it is looked up. */
  answer: string | null;
  /** How the data was found, for those who want to check it. */
  query: string | null;
  found: number | null;
  /** Of all, when only the first of them were read. */
  total: number | null;
  /** Something in it was cut, so no number is said. */
  isPartial: boolean;
  error: Problem | null;
}

export interface Problem {
  words: string;
  /** The same question can work a moment later. */
  canRetry: boolean;
}

const REMEMBERED = 3;
const MAX_ANSWER = 1_500;

/** The last few exchanges, so that "and in the other course?" is understood. */
export function contextOf(exchanges: readonly Exchange[]) {
  return exchanges
    .filter(({ answer }) => answer !== null)
    .slice(-REMEMBERED)
    .map(
      ({ question, query, answer }) =>
        `User: ${question}\nQuery: ${query ?? "none"}\nResponse: ${(answer ?? "").slice(0, MAX_ANSWER)}`,
    )
    .join("\n\n");
}

export const foundWords = (count: number) =>
  count === 1 ? "1 result" : `${count} results`;

/** What the server says is written for developers. */
export function problemOf(message?: string): Problem {
  if (message?.includes("not responding")) {
    const words = "The assistant does not answer at the moment.";
    return { words, canRetry: true };
  }
  if (message?.includes("supported query")) {
    const words =
      "This question is not possible yet. Ask for one thing, such as a number or a list.";
    return { words, canRetry: false };
  }
  return { words: "That did not work.", canRetry: true };
}
