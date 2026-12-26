import type { CodeResult, RunState } from "@tutly/utils/code-run";

const PAUSE_MS = 600;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Starts a run on the server and waits for it. `null` when nobody wants it any
 * more, which `say` tells by answering no.
 */
export async function runOnServer({
  start,
  read,
  say,
}: {
  start: () => Promise<{ runId: string }>;
  read: (runId: string) => Promise<RunState | null>;
  /** How many are before this one, or `null` while it runs. */
  say: (ahead: number | null) => boolean;
}): Promise<CodeResult | null> {
  // Forgotten after a restart of the runner: then once more from the start.
  for (let tries = 0; tries < 2; tries++) {
    const { runId } = await start();
    for (;;) {
      const answer = await read(runId);
      if (!answer) break;
      if (answer.state === "DONE") return answer.result;
      if (!say(answer.state === "WAITING" ? answer.ahead : null)) return null;
      await pause(PAUSE_MS);
    }
  }
  throw new Error("The run was forgotten twice");
}
