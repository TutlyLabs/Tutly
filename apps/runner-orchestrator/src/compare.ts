/**
 * Runs the newest hand-ins again and compares the results with the stored
 * ones. It only reads: no result, point or status changes, and it shows no
 * names and no code. It waits while the runner itself has work.
 *
 *   node --import tsx src/compare.ts 50
 */
import { spawn } from "node:child_process";
import path from "node:path";

import { runBrowser } from "./browser-runner.js";
import { claimRun } from "./callback.js";
import { compareResults } from "./compare-results.js";
import { db } from "./db.js";
import { env } from "./env.js";
import { assembleWorkspace, cleanupWorkspace } from "./sandbox.js";

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const say = (line: string) => process.stdout.write(`${line}\n`);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function isRunnerBusy(): Promise<boolean> {
  try {
    const res = await fetch(
      `http://127.0.0.1:${env.TEST_RUNNER_PORT}/internal/queue`,
      {
        headers: { "x-worker-secret": env.TEST_RUNNER_SECRET },
        signal: AbortSignal.timeout(5_000),
      },
    );
    const queue = (await res.json()) as { active: number; queueDepth: number };
    return queue.active + queue.queueDepth > 0;
  } catch {
    return false;
  }
}

/** The most memory seen, in MB. Docker answers about once in two seconds. */
function watchMemory(container: string) {
  let highest = 0;
  let isOver = false;
  const look = () => {
    if (isOver) return;
    const args = ["stats", "--no-stream", "--format", "{{.MemUsage}}"];
    const child = spawn("docker", [...args, container], {
      stdio: ["ignore", "pipe", "ignore"],
    });
    child.stdout.on("data", (chunk: Buffer) => {
      const [, amount, unit] = /([\d.]+)(MiB|GiB)/.exec(chunk.toString()) ?? [];
      const mb = Number(amount ?? 0) * (unit === "GiB" ? 1024 : 1);
      highest = Math.max(highest, mb);
    });
    child.on("error", () => undefined);
    child.on("exit", () => setTimeout(look, 200));
  };
  look();
  return () => {
    isOver = true;
    return Math.round(highest);
  };
}

const wanted = Number(process.argv[2] ?? 50);
const finished = await db.submissionTestRun.findMany({
  where: {
    status: { in: ["PASSED", "FAILED", "ERROR"] },
    outputSummary: { path: ["source"], equals: "runner-orchestrator" },
  },
  orderBy: { completedAt: "desc" },
  // Several runs of one hand-in count once.
  take: wanted * 3,
  select: {
    id: true,
    submissionId: true,
    status: true,
    outputSummary: true,
    startedAt: true,
    completedAt: true,
  },
});
const seen = new Set<string>();
const runs = finished
  .filter(({ submissionId }: { submissionId: string }) => {
    if (seen.has(submissionId)) return false;
    seen.add(submissionId);
    return true;
  })
  .slice(0, wanted);
say(`${runs.length} hand-ins with ${env.BROWSER_IMAGE}\n`);

const total = { same: 0, before: 0, now: 0, longest: 0, memory: 0 };
for (const [index, run] of runs.entries()) {
  while (await isRunnerBusy()) await wait(2_000);

  const { run: found } = await claimRun(run.id, { peek: true });
  if (!found) {
    say(`${index + 1}. ${run.id}: not found`);
    continue;
  }
  const start = Date.now();
  const { cwd } = await assembleWorkspace({
    testRunId: run.id,
    submissionData: found.submission.data,
    sandboxTemplate: found.assignment.sandboxTemplate,
    hiddenTestFiles: found.assignment.hiddenTestFiles,
  });
  const memory = watchMemory(`tutly-browser-${path.basename(cwd)}`);
  const outcome = await runBrowser(cwd).finally(() => cleanupWorkspace(cwd));
  const took = Date.now() - start;
  const highest = memory();
  const before =
    (run.completedAt?.getTime() ?? 0) - (run.startedAt?.getTime() ?? 0);

  const result = compareResults(run, outcome);
  if (result.isSame) total.same += 1;
  total.before += before;
  total.now += took;
  total.longest = Math.max(total.longest, took);
  total.memory = Math.max(total.memory, highest);
  say(
    [
      `${index + 1}.`.padEnd(4),
      (result.isSame ? "same" : "DIFFERENT").padEnd(10),
      result.now.padEnd(10),
      `${seconds(took)} (before ${seconds(before)})`.padEnd(26),
      `${highest} MB`,
      result.isSame
        ? ""
        : `  ${run.id}: before ${result.before}, passes now ${result.nowPass}, fails now ${result.nowFail}, missing ${result.missing}, new ${result.added}`,
    ].join(" "),
  );
}

const each = Math.max(runs.length, 1);
say(
  `\n${total.same} of ${runs.length} are the same. ` +
    `Average ${seconds(total.now / each)}, before ${seconds(total.before / each)}. ` +
    `Longest ${seconds(total.longest)}. Most memory ${total.memory} MB.`,
);
await db.$disconnect();
process.exit(total.same === runs.length ? 0 : 1);
