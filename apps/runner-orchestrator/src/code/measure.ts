/**
 * How long "Run" takes on this server for each installed language, when nobody
 * else waits. It uses its own small programs and stores nothing.
 *
 *   node --import tsx src/code/measure.ts
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import type { CodeRun, Language } from "@tutly/utils/code-run";
import { LANGUAGE_IDS, LANGUAGES, limitsFor } from "@tutly/utils/code-run";

import { coolDown, hasImage, imageOf, warmUp } from "./pool.js";
import { runCode } from "./run-code.js";
import { TOOLCHAINS } from "./toolchains.js";

const TIMES = 5;
const TESTS = 5;

const PROGRAMS: Record<Language, string> = {
  c: `#include <stdio.h>
int main() { int a, b; scanf("%d %d", &a, &b); printf("%d\\n", a + b); }`,
  cpp: `#include <bits/stdc++.h>
using namespace std;
int main() {
  vector<int> v(2);
  for (int &x : v) cin >> x;
  sort(v.begin(), v.end());
  map<int, string> names{{v[0], "a"}, {v[1], "b"}};
  cout << accumulate(v.begin(), v.end(), 0) << endl;
}`,
  java: `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    List<Integer> all = new ArrayList<>(List.of(in.nextInt(), in.nextInt()));
    Collections.sort(all);
    System.out.println(all.stream().mapToInt(x -> x).sum());
  }
}`,
  python: "a, b = map(int, input().split())\nprint(a + b)",
  javascript: `const [a, b] = require("fs").readFileSync(0, "utf8").split(" ").map(Number);
console.log(a + b);`,
  go: `package main
import "fmt"
func main() { var a, b int; fmt.Scan(&a, &b); fmt.Println(a + b) }`,
  sql: "select a + b as sum from numbers",
};

const runOf = (language: Language) =>
  ({
    language,
    files: { [LANGUAGES[language].mainFile]: PROGRAMS[language] },
    tests: Array.from({ length: TESTS }, (_, i) =>
      language === "sql"
        ? {
            id: String(i),
            setup: `create table numbers (a int, b int); insert into numbers values (${i}, 40)`,
            expected: { columns: ["sum"], rows: [[i + 40]] },
          }
        : { id: String(i), stdin: `${i} 40\n`, expected: String(i + 40) },
    ),
    limits: limitsFor(language),
  }) as CodeRun;

const middle = (all: number[]) =>
  [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)]!;

async function sizeOf(image: string) {
  const { stdout } = await promisify(execFile)("docker", [
    ...["image", "inspect", "--format", "{{.Size}}", image],
  ]);
  return `${Math.round(Number(stdout) / 1e6)} MB`;
}

const rows: Record<string, Record<string, string>> = {};
for (const language of LANGUAGE_IDS) {
  const { image } = TOOLCHAINS[language];
  if (!(await hasImage(image))) continue;
  const answers: number[] = [];
  const tests: number[] = [];
  let memoryKb = 0;
  for (let i = 0; i < TIMES; i++) {
    await warmUp([image]);
    const start = performance.now();
    const { status, results } = await runCode(runOf(language));
    answers.push(performance.now() - start);
    if (results.some(({ outcome }) => outcome !== "PASSED") || !results[0]) {
      throw new Error(`${language}: ${status} ${JSON.stringify(results[0])}`);
    }
    tests.push(...results.map(({ timeMs = 0 }) => timeMs));
    memoryKb = Math.max(
      memoryKb,
      ...results.map((result) => result.memoryKb ?? 0),
    );
  }
  rows[LANGUAGES[language].name] = {
    [`"Run" with ${TESTS} tests`]: `${Math.round(middle(answers))} ms`,
    slowest: `${Math.round(Math.max(...answers))} ms`,
    "processor per test": `${middle(tests)} ms`,
    memory: `${Math.round(memoryKb / 1024)} MB`,
    image: await sizeOf(imageOf(image)),
  };
}
console.table(rows);
await coolDown();
process.exit(0);
