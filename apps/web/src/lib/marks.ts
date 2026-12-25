export const MAX_MARK = 10;

interface StoredPoint {
  category: string;
  score: number;
}

const formPoint = (points: StoredPoint[] | undefined) =>
  points?.find((point) => point.category === "OTHER");

/** Text of the mark field. Empty means no mark, "0" is a mark. */
export const markText = (points: StoredPoint[] | undefined) =>
  formPoint(points)?.score.toString() ?? "";

/** The field's next text, or null when the typed text is not a mark. */
export const typedMark = (text: string) => {
  if (text === "") return "";
  if (!/^\d+$/.test(text) || Number(text) > MAX_MARK) return null;
  return Number(text).toString();
};

/** What to save. An empty field removes a stored mark. */
export const marksToSave = (
  text: string,
  points: StoredPoint[] | undefined,
) => {
  if (text !== "") return [{ category: "OTHER", score: Number(text) }];
  return formPoint(points) ? [{ category: "OTHER", score: null }] : [];
};
