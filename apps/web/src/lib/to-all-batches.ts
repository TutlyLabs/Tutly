interface Batch {
  id: string;
  label: string;
}

const list = (labels: string[]) =>
  labels.length < 2
    ? (labels[0] ?? "")
    : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;

const labelsOf = (batches: readonly Batch[]) =>
  list(batches.map(({ label }) => label));

/** "Class 53 is in Batch-1. Batch-2 did not work." */
export const missedWords = (
  name: string,
  done: readonly Batch[],
  missed: readonly Batch[],
) => `${name} is in ${labelsOf(done)}. ${labelsOf(missed)} did not work.`;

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
