import type { RouterOutputs } from "@/trpc/react";

type ImportStatus = RouterOutputs["userImports"]["status"];
type Finished = Exclude<ImportStatus, { state: "running" }>;
type Progress = { done: number; total: number };

const POLL_MS = 1_500;
const GIVE_UP_AFTER_MS = 30_000;

/**
 * Asks until the import has ended. The import does not depend on this, so a
 * lost request is only asked again. Null after 30 seconds without an answer.
 */
export async function followImport(
  ask: () => Promise<ImportStatus>,
  onProgress: (progress: Progress) => void,
): Promise<Finished | null> {
  let lastAnswerAt = Date.now();
  for (;;) {
    try {
      const status = await ask();
      if (status.state !== "running") return status;
      lastAnswerAt = Date.now();
      if (status.progress) onProgress(status.progress);
    } catch {
      if (Date.now() - lastAnswerAt >= GIVE_UP_AFTER_MS) return null;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}
