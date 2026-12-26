interface Batch {
  id: string;
  label: string;
}

const list = (labels: string[], word: "and" | "or") =>
  labels.length < 2
    ? (labels[0] ?? "")
    : `${labels.slice(0, -1).join(", ")} ${word} ${labels.at(-1)}`;

const labelsOf = (batches: readonly Batch[], word: "and" | "or") =>
  list(
    batches.map(({ label }) => label),
    word,
  );

/** "Class 53 is in Batch-1, but not in Batch-2 yet." */
export const missedWords = (
  name: string,
  done: readonly Batch[],
  missed: readonly Batch[],
) =>
  `${name} is in ${labelsOf(done, "and")}, but not in ${labelsOf(missed, "or")} yet.`;

/** Tries every batch, also after one of them failed. */
export async function toAllBatches<T extends Batch>(
  batches: readonly T[],
  add: (batch: T) => Promise<unknown>,
) {
  const done: T[] = [];
  const missed: T[] = [];
  for (const batch of batches) {
    try {
      await add(batch);
      done.push(batch);
    } catch {
      missed.push(batch);
    }
  }
  return { done, missed };
}
