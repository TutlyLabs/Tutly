import type { QueueItem } from "./Stage";

export interface Draft {
  score: number | null;
  words: string;
  /** The student may show these words on their profile. */
  mayShow: boolean;
}

export const draftOf = ({ own, words, mayShow }: QueueItem): Draft => ({
  score: own,
  words,
  mayShow,
});

/** A yes was for the words that stood there, so other words start without. */
export const withWords = (
  item: Pick<QueueItem, "words" | "mayShow">,
  draft: Draft,
  words: string,
): Draft => ({
  ...draft,
  words,
  mayShow: draft.mayShow && !(item.mayShow && draft.words === item.words),
});
