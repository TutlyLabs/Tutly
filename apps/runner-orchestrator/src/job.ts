import { containerNameOf, runBrowser } from "./browser-runner.js";
import { claimRun, postResults } from "./callback.js";
import { logger } from "./logger.js";
import { projectsOf } from "./projects.js";
import { requeueOrFail } from "./recovery.js";

/** Resolves to a reason when the run could not be graded. */
export async function processJob(
  testRunId: string,
): Promise<string | undefined> {
  const log = logger.child({ testRunId });

  try {
    const claim = await claimRun(testRunId);
    if (!claim.claimed || !claim.run) {
      log.info("claim skipped (run not in QUEUED state)");
      return undefined;
    }
    const { run } = claim;

    log.info("claimed; running tests");
    const outcome = await runBrowser(
      projectsOf(run),
      containerNameOf(testRunId),
    );

    if (outcome.kind === "spawn-failed") {
      log.error({ error: outcome.error }, "spawn failed");
      await postResults({
        testRunId,
        status: "ERROR",
        errorMessage: `runner-spawn-failed: ${outcome.error}`,
      });
      return "spawn-failed";
    }

    if (outcome.kind === "timeout") {
      log.warn("run timed out");
      await postResults({
        testRunId,
        status: "ERROR",
        errorMessage: "runner timeout",
      });
      return "timeout";
    }

    if (outcome.kind === "oom") {
      log.warn("run hit memory cap");
      await postResults({
        testRunId,
        status: "ERROR",
        errorMessage: "runner OOM",
      });
      return "oom";
    }

    const { report } = outcome;
    log.info(
      {
        total: report.results.length,
        passed: report.results.filter((r) => r.passed).length,
        status: report.status,
      },
      "run complete",
    );

    const delivered = await postResults({
      testRunId,
      status: report.status,
      results: report.results,
      jestReport: report.raw,
      errorMessage: report.errorMessage,
    });
    if (!delivered) {
      await requeueOrFail({ id: testRunId });
      return "undelivered";
    }
  } catch (err) {
    log.error({ err }, "job failed unexpectedly");
    await postResults({
      testRunId,
      status: "ERROR",
      errorMessage: err instanceof Error ? err.message : String(err),
    }).catch(() => undefined);
    return "error";
  }
}
