import type { RunOutcome } from "./report.js";
import type { AssembledWorkspace } from "./sandbox.js";
import { runBrowser } from "./browser-runner.js";
import { runnerMode } from "./env.js";
import { runJest } from "./jest-runner.js";

export async function runTests(
  workspace: AssembledWorkspace,
): Promise<RunOutcome> {
  if (runnerMode !== "jest") return runBrowser(workspace.cwd);

  // The browser driver passes an empty manifest itself; jest would report zero tests as an error.
  if (!workspace.hasTestFiles) {
    return {
      kind: "completed",
      report: { status: "PASSED", results: [], raw: { noTests: true } },
      stderrTail: "",
    };
  }
  return runJest(workspace.cwd);
}
