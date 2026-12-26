import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { afterAll, describe, expect, it } from "vitest";

import { functionFiles, toStdin } from "@tutly/utils/code-functions";
import { limitsFor, type ProgramRun } from "@tutly/utils/code-run";

import type { StartWorker, WorkerMessage } from "./frame";
import { runJavaScript } from "./javascript";

/** What a browser gives a worker and a thread of Node does not. */
const PRELUDE = `
const { parentPort } = require("node:worker_threads");
const vm = require("node:vm");
globalThis.self = globalThis;
delete globalThis.process; delete globalThis.require; delete globalThis.module;
self.postMessage = (value) => parentPort.postMessage(value);
self.addEventListener = () => {};
// As in a browser, a message that nobody waits for is no mistake.
parentPort.on("message", (data) => self.onmessage?.({ data }));
`;

const startWorker: StartWorker = ({ source, input, timeoutMs, onSaid }) =>
  new Promise((resolve) => {
    // Its own script, so that a mistake in it is found while it is read.
    const worker = new Worker(
      `${PRELUDE}\nvm.runInThisContext(${JSON.stringify(source)}, { filename: "code.js" });`,
      { eval: true },
    );
    const end = (message: Exclude<WorkerMessage, { kind: "said" }>) => {
      clearTimeout(timer);
      void worker.terminate();
      resolve(message);
    };
    let timer = setTimeout(() => end({ kind: "timeout" }), timeoutMs + 5000);
    worker.on("message", (message: WorkerMessage | { kind: "started" }) => {
      if (message.kind === "started") {
        clearTimeout(timer);
        timer = setTimeout(() => end({ kind: "timeout" }), timeoutMs);
      } else if (message.kind === "said") onSaid?.(message.value);
      else end(message);
    });
    worker.on("error", (error: Error) =>
      end({
        kind: "broken",
        message: String(error),
        line: Number(/code\.js:(\d+)/.exec(error.stack ?? "")?.[1] ?? 0),
      }),
    );
    worker.postMessage(input);
  });

const folder = mkdtempSync(path.join(tmpdir(), "tutly-js-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const runOf = (
  files: Record<string, string>,
  stdin = "",
  timeMs = 4000,
): ProgramRun => ({
  language: "javascript",
  files,
  tests: [{ id: "1", stdin }],
  limits: { ...limitsFor("javascript"), timeMs },
});

const inBrowser = async (code: string, stdin = "") => {
  const result = await runJavaScript(
    runOf({ "main.js": code }, stdin),
    startWorker,
  );
  return result && result.results[0]!;
};

/** Through a real pipe, because a socket cannot be opened as /dev/stdin. */
const inNode = (code: string, input = "") => {
  writeFileSync(path.join(folder, "main.js"), code);
  writeFileSync(path.join(folder, "input"), input);
  return execFileSync("sh", ["-c", "cat input | node main.js"], {
    cwd: folder,
    encoding: "utf8",
    // Without the colours that some machines ask for.
    env: { PATH: process.env.PATH, NO_COLOR: "1" } as never,
  });
};

const INPUT = "3\n10 20 30\nlast line\n";

describe("JavaScript in the browser prints what Node prints", () => {
  it.each<[string, string]>([
    [
      "reads everything at once",
      `const [n, row] = require("fs").readFileSync(0, "utf8").split("\\n");
       console.log(Number(n) + row.split(" ").map(Number).reduce((a, b) => a + b));`,
    ],
    [
      "reads bytes",
      `console.log(require("node:fs").readFileSync("/dev/stdin").toString().trim().length)`,
    ],
    [
      "reads line by line",
      `const rl = require("readline").createInterface({ input: process.stdin });
       const lines = []; rl.on("line", (l) => lines.push(l)).on("close", () => console.log(lines.join("|")));`,
    ],
    [
      "awaits its lines",
      `const rl = require("readline").createInterface({ input: process.stdin });
       (async () => { let n = 0; for await (const l of rl) n += l.length; console.log(n); })();`,
    ],
    [
      "listens to the input",
      `let s = ""; process.stdin.setEncoding("utf8"); process.stdin.on("data", (d) => s += d); process.stdin.on("end", () => console.log(s.length));`,
    ],
    [
      "prints values as Node does",
      `console.log([1, 2, 3], "text", ["a", "it's"], { a: 1, "b-c": "x" }, null, undefined, true, -0, 1n);
       console.log([[1, 2], [3]], [], {}); console.log(); console.log("a\\tb", 0.1 + 0.2, 1e21, NaN);
       process.stdout.write("no end");`,
    ],
    [
      "waits for timers, in their order",
      `setTimeout(() => console.log("late"), 30); setTimeout(() => console.log("soon"), 1);
       Promise.resolve().then(() => console.log("first")); console.log("now");
       let n = 0; const t = setInterval(() => { console.log(++n); if (n === 2) clearInterval(t); }, 40);`,
    ],
    ["stops when told to", `console.log(1); process.exit(0); console.log(2);`],
    ["returns at the top", `console.log(1); return; console.log(2);`],
    [
      "uses names that a browser has",
      `const name = "x", status = 2, top = 3, self = 4, location = 5; console.log(name, status, top, self, location);`,
    ],
  ])("%s", async (_, code) => {
    expect(await inBrowser(code, INPUT)).toMatchObject({
      outcome: "RAN",
      stdout: inNode(code, INPUT),
    });
  });

  it.each([
    ["a list that Node prints in columns", "console.log([1,2,3,4,5,6,7])"],
    ["a format", 'console.log("%d%%", 5)'],
    ["a Map", "console.log(new Map([[1, 2]]))"],
    ["another module", 'require("crypto")'],
    ["a part of the console", "console.table([1])"],
  ])("leaves %s to the server", async (_, code) => {
    expect(await inBrowser(code)).toBeNull();
  });
});

describe("what goes wrong", () => {
  it("names the line of a mistake that cannot be read", async () => {
    const files = { "main.js": "const a = 1;\nconst b = ;\n" };
    expect(await runJavaScript(runOf(files), startWorker)).toMatchObject({
      status: "DID_NOT_COMPILE",
      compile: { notes: [{ file: "main.js", line: 2, isError: true }] },
      results: [],
    });
  });

  it("names the line of a crash and keeps what was printed", async () => {
    expect(
      await inBrowser("console.log('before');\nlet a;\na.b.c;\n"),
    ).toMatchObject({
      outcome: "CRASHED",
      stdout: "before\n",
      place: { file: "main.js", line: 3 },
      stderr: expect.stringContaining("TypeError"),
    });
  });

  it("ends a loop without end, with what it printed", async () => {
    const run = runOf(
      { "main.js": "console.log('hello'); while (true) {}" },
      "",
      100,
    );
    const result = await runJavaScript(
      {
        ...run,
        tests: Array.from({ length: 5 }, (_, i) => ({ id: `${i}`, stdin: "" })),
      },
      startWorker,
    );
    expect(result?.results.map(({ outcome }) => outcome)).toEqual([
      "TOO_SLOW",
      "TOO_SLOW",
      "TOO_SLOW",
      "NOT_RUN",
      "NOT_RUN",
    ]);
    expect(result?.results[0]?.stdout).toBe("hello\n");
  });

  it("ends a program that prints without end", async () => {
    expect(
      await inBrowser("while (true) console.log('again and again');"),
    ).toMatchObject({ outcome: "TOO_MUCH_OUTPUT" });
  });
});

describe("a function to write", () => {
  const signature = {
    name: "twoSum",
    params: [
      { name: "nums", type: "int[]" as const },
      { name: "target", type: "int" as const },
    ],
    returns: "int[]" as const,
  };
  const solve = async (code: string) => {
    const files = functionFiles("javascript", signature, code);
    const run = runOf(files, toStdin([[2, 7], 9]));
    const result = await runJavaScript(
      { ...run, tests: [{ ...run.tests[0]!, expected: "[0,1]" }] },
      startWorker,
    );
    return result?.results[0];
  };

  it("runs with our main file, however it is written", async () => {
    for (const code of [
      "function twoSum(nums, target) { console.log(nums); return [0, 1]; }",
      "const twoSum = (nums, target) => { console.log(nums); return [0, 1]; }; // end",
    ])
      expect(await solve(code)).toMatchObject({
        outcome: "PASSED",
        printed: "[ 2, 7 ]\n",
        stdout: "[0,1]\n",
      });
  });

  it("names the line in the student's file", async () => {
    expect(
      await solve("function twoSum(nums) {\n  return nums.x.y;\n}"),
    ).toMatchObject({
      outcome: "CRASHED",
      place: { file: "solution.js", line: 2 },
    });
  });
});
