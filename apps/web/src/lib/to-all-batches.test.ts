import { describe, expect, it, vi } from "vitest";

import { missedWords, toAllBatches } from "./to-all-batches";

const [one, two, three] = [1, 2, 3].map((n) => ({
  id: `c${n}`,
  label: `Batch-${n}`,
})) as [Batch, Batch, Batch];
interface Batch {
  id: string;
  label: string;
}

describe("a class for several batches", () => {
  it("goes on after one that failed, and says which", async () => {
    const add = vi.fn((batch: Batch) =>
      batch === two ? Promise.reject(new Error("x")) : Promise.resolve(),
    );
    const { done, missed } = await toAllBatches([two, three], add);
    expect(add).toHaveBeenCalledTimes(2);
    expect({ done, missed }).toEqual({ done: [three], missed: [two] });
    expect(missedWords("Class 53", [one, ...done], missed)).toBe(
      "Class 53 is in Batch-1 and Batch-3, but not in Batch-2 yet.",
    );
  });

  it("names every batch that failed", () => {
    expect(missedWords("Class 53", [one], [two, three])).toBe(
      "Class 53 is in Batch-1, but not in Batch-2 or Batch-3 yet.",
    );
  });
});
