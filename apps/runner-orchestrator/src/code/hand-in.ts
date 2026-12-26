import { claimRun, postResults } from "../callback.js";
import { db } from "../db.js";
import { requeueOrFail } from "../recovery.js";
import { isInstalled } from "./languages.js";
import { runCode } from "./run-code.js";

/** A coding exercise has its own lane, next to the tests in the browser. */
export async function isCodeHandIn(testRunId: string): Promise<boolean> {
  const run = await db.submissionTestRun.findUnique({
    where: { id: testRunId },
    select: { assignment: { select: { submissionMode: true } } },
  });
  return (run?.assignment.submissionMode as string | undefined) === "CODE";
}

export async function runHandIn(testRunId: string): Promise<void> {
  const { claimed, run } = await claimRun(testRunId);
  if (!claimed || !run?.codeRun) return;
  try {
    if (!isInstalled(run.codeRun.language)) {
      throw new Error(`${run.codeRun.language} is not installed`);
    }
    const codeResult = await runCode(run.codeRun);
    if (await postResults({ testRunId, codeResult })) return;
  } catch (err) {
    // The container is at fault, not the work: it gets a second chance.
    await requeueOrFail({ id: testRunId });
    throw err;
  }
  await requeueOrFail({ id: testRunId });
}
