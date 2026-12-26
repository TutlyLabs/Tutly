import type { CodeResult, CodeRun, Language } from "@tutly/utils/code-run";

import { runSqlHere, stopSql } from "./sql-worker-client";

export type { NamedTable } from "./sql";
export { readTables } from "./sql-worker-client";

/** These answer at once, on every device, without the server. */
const HERE: Language[] = ["javascript", "sql"];

export const runsInBrowser = (language: Language) => HERE.includes(language);

/** `null`: this browser cannot, so the server has to. */
export async function runInBrowser(run: CodeRun): Promise<CodeResult | null> {
  try {
    // SQL reaches nothing but its own tables, so it needs no closed frame.
    if (run.language === "sql") return await runSqlHere(run);
    if (run.language !== "javascript") return null;
    const [{ runJavaScript }, { startWorker }] = await Promise.all([
      import("./javascript"),
      import("./frame"),
    ]);
    return await runJavaScript(run, startWorker);
  } catch {
    return null;
  }
}

/** Ends what is still running, for a student who presses "Stop". */
export async function stopInBrowser() {
  stopSql();
  const { stopWorker } = await import("./frame");
  await stopWorker();
}
