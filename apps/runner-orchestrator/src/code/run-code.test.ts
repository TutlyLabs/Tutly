import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type {
  CodeRun,
  Language,
  ProgramTest,
  SqlTest,
} from "@tutly/utils/code-run";
import { LANGUAGES, limitsFor } from "@tutly/utils/code-run";

import type { runCode as RunCode } from "./run-code.js";

const PREFIX = "tutly-code-";

const hasImage = (image: string) => {
  try {
    execFileSync("docker", ["image", "inspect", `${PREFIX}${image}`], {
      stdio: "ignore",
      timeout: 10_000,
    });
    return true;
  } catch {
    return false;
  }
};
/** `runtime/code/test.sh` builds them first, and then none may be missing. */
const isOff = (image: string) => !process.env.CODE_IMAGES && !hasImage(image);

const ADD: ProgramTest[] = [
  { id: "1", stdin: "2 40\n", expected: "42" },
  { id: "2", stdin: "5 5\n", expected: "10", isHidden: true },
];

let runCode: typeof RunCode;
beforeAll(async () => {
  for (const [name, value] of Object.entries({
    TEST_RUNNER_SECRET: "only-for-this-test",
    WEB_BASE_URL: "http://localhost:3000",
    DATABASE_URL: "postgresql://localhost/none",
    CODE_IMAGE_PREFIX: PREFIX,
  })) {
    vi.stubEnv(name, value);
  }
  ({ runCode } = await import("./run-code.js"));
});
afterAll(async () => {
  await (await import("./pool.js")).coolDown();
});

const run = (
  language: Language,
  code: string | Record<string, string>,
  tests: ProgramTest[] | SqlTest[] = ADD,
) =>
  runCode({
    language,
    files:
      typeof code === "string"
        ? { [LANGUAGES[language].mainFile]: code }
        : code,
    tests,
    limits: limitsFor(language, { seconds: 1 }),
  } as CodeRun);

const JAVA = (body: string) => `import java.util.*;
public class Main {
  public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    ${body}
  }
}`;

interface Sample {
  image: string;
  right: string;
  wrong: string;
  /** With the line of the mistake. */
  broken: [code: string, line: number];
  crash: [code: string, expected: Record<string, unknown>];
  endless: string;
  greedy: string;
}

const SAMPLES: Partial<Record<Language, Sample>> = {
  c: {
    image: "c",
    right: `#include <stdio.h>
int main() { int a, b; scanf("%d %d", &a, &b); printf("%d\\n", a + b); }`,
    wrong: `#include <stdio.h>
int main() { puts("7"); }`,
    broken: ["int main() {\n  int a = ;\n  return a;\n}", 2],
    crash: [
      "int main() { volatile int *p = 0; return *p; }",
      { exitCode: 139 },
    ],
    endless: "int main() { for (;;); }",
    greedy: `#include <stdlib.h>
#include <string.h>
int main() { for (;;) memset(malloc(1 << 20), 1, 1 << 20); }`,
  },
  cpp: {
    image: "c",
    right: `#include <bits/stdc++.h>
using namespace std;
int main() { int a, b; cin >> a >> b; cout << a + b << endl; }`,
    wrong: `#include <iostream>
int main() { std::cout << 7; }`,
    broken: ["#include <iostream>\nint main() {\n  cout << 1;\n}", 3],
    crash: [
      "#include <vector>\nint main() { std::vector<int> v; v.at(5); }",
      { stderr: expect.stringContaining("out_of_range") },
    ],
    endless: "int main() { for (volatile int i = 0;; i = i + 1); }",
    greedy: `#include <vector>
int main() { std::vector<std::vector<int>> v; for (;;) v.emplace_back(1 << 20, 1); }`,
  },
  java: {
    image: "java",
    right: JAVA("System.out.println(in.nextInt() + in.nextInt());"),
    wrong: JAVA("System.out.println(7);"),
    broken: [JAVA("int a = 1"), 5],
    crash: [
      JAVA("int[] a = new int[1];\n    a[5] = 1;"),
      {
        exitCode: 1,
        place: { file: "Main.java", line: 6 },
        stderr: expect.stringContaining("ArrayIndexOutOfBounds"),
      },
    ],
    endless: JAVA("while (true);"),
    greedy: JAVA(
      "List<int[]> all = new ArrayList<>();\n    while (true) all.add(new int[1 << 20]);",
    ),
  },
  python: {
    image: "python",
    right: "a, b = map(int, input().split())\nprint(a + b)",
    wrong: "print(7)",
    broken: ["a = 1\nif a:\nprint(a)", 3],
    crash: [
      "def last(x):\n    return x[5]\n\nlast([1])",
      { exitCode: 1, place: { file: "main.py", line: 2 } },
    ],
    endless: "while True: pass",
    greedy: "a = []\nwhile True: a.append('x' * 1000000)",
  },
  javascript: {
    image: "node",
    right: `const [a, b] = require("fs").readFileSync(0, "utf8").split(" ").map(Number);
console.log(a + b);`,
    wrong: "console.log(7);",
    broken: ["let a = 1;\nconst b = ;", 2],
    crash: [
      "function last() {\n  return null.x;\n}\nlast();",
      {
        exitCode: 1,
        place: { file: "main.js", line: 2 },
        stderr: expect.not.stringMatching(/node:|Node\.js/),
      },
    ],
    endless: "while (true);",
    greedy: "const a = [];\nwhile (true) a.push(new Array(1e5).fill(1.5));",
  },
};

describe.each(Object.entries(SAMPLES) as [Language, Sample][])(
  "%s",
  (language, sample) => {
    describe.skipIf(isOff(sample.image))("its image", () => {
      const only = [ADD[0]!];

      it("runs a right solution, and says little about a hidden test", async () => {
        const { status, results } = await run(language, sample.right);
        const measured = {
          timeMs: expect.any(Number),
          memoryKb: expect.any(Number),
        };
        expect({ status, results }).toEqual({
          status: "DONE",
          results: [
            {
              id: "1",
              outcome: "PASSED",
              stdout: expect.stringContaining("42"),
              ...measured,
            },
            { id: "2", outcome: "PASSED", ...measured },
          ],
        });
      });

      it("tells where an answer is wrong", async () => {
        const { results } = await run(language, sample.wrong);
        expect(results).toMatchObject([
          { outcome: "WRONG_OUTPUT", difference: { answer: { line: 1 } } },
          { outcome: "WRONG_OUTPUT" },
        ]);
        expect(results[1]).not.toHaveProperty("stdout");
      });

      it("names the line that does not compile", async () => {
        const [code, line] = sample.broken;
        const { status, compile, results } = await run(language, code);
        expect(status).toBe("DID_NOT_COMPILE");
        expect(results).toEqual([]);
        expect(compile?.notes).toContainEqual(
          expect.objectContaining({
            file: LANGUAGES[language].mainFile,
            line,
            isError: true,
          }),
        );
        expect(compile?.output).not.toContain("/work");
      });

      it("explains a crash", async () => {
        const [code, expected] = sample.crash;
        const { results } = await run(language, code, only);
        expect(results).toMatchObject([{ outcome: "CRASHED", ...expected }]);
      });

      it("ends what does not end", async () => {
        const tests = Array.from({ length: 5 }, (_, i) => ({
          ...only[0]!,
          id: String(i),
        }));
        const { results } = await run(language, sample.endless, tests);
        expect(results.map(({ outcome }) => outcome)).toEqual([
          "TOO_SLOW",
          ...["NOT_RUN", "NOT_RUN", "NOT_RUN", "NOT_RUN"],
        ]);
      });

      it("ends what takes too much memory", async () => {
        const { results } = await run(language, sample.greedy, only);
        expect(results).toMatchObject([{ outcome: "TOO_MUCH_MEMORY" }]);
      });
    });
  },
);

describe.skipIf(isOff("python"))("a solution that is only slow", () => {
  it("still gets the points of the small tests", async () => {
    const tests = ["1", "9", "2", "9", "9", "3"].map((stdin, i) => ({
      id: String(i),
      stdin,
      expected: stdin,
    }));
    const { results } = await run(
      "python",
      "n = int(input())\nwhile n == 9: pass\nprint(n)",
      tests,
    );
    expect(results.map(({ outcome }) => outcome)).toEqual([
      ...["PASSED", "TOO_SLOW", "PASSED", "TOO_SLOW", "TOO_SLOW"],
      "NOT_RUN",
    ]);
  });
});

describe("input and output by their names", () => {
  it.skipIf(isOff("python"))("work in Python", async () => {
    const { results } = await run(
      "python",
      `a, b = map(int, open("/dev/stdin").read().split())
open("/dev/stderr", "w").write("adding")
open("/dev/stdout", "w").write(str(a + b))`,
    );
    expect(results).toMatchObject([
      { outcome: "PASSED", stderr: "adding" },
      { outcome: "PASSED" },
    ]);
  });

  it.skipIf(isOff("node"))("work in JavaScript", async () => {
    const { results } = await run(
      "javascript",
      `const fs = require("fs");
const [a, b] = fs.readFileSync("/dev/stdin", "utf8").split(" ").map(Number);
fs.writeFileSync("/dev/stdout", String(a + b));`,
    );
    expect(results).toMatchObject([
      { outcome: "PASSED" },
      { outcome: "PASSED" },
    ]);
  });
});

describe.skipIf(isOff("java"))("a function in Java", () => {
  it("names the line in the student's own file", async () => {
    const { results } = await run("java", {
      "Main.java": JAVA("System.out.println(new Solution().half(0));"),
      "Solution.java":
        "class Solution {\n  int half(int a) {\n    return 1 / a;\n  }\n}",
    });
    expect(results[0]).toMatchObject({
      outcome: "CRASHED",
      place: { file: "Solution.java", line: 3 },
    });
  });
});

describe.skipIf(isOff("node"))("sql", () => {
  const setup = `create table people (name text, mark int, at text);
insert into people values ('Asha', 90, '2026-01-05'), ('Ravi', 70, '2026-02-01');`;
  const ask = (query: string, test: Omit<SqlTest, "id" | "setup">) =>
    run("sql", query, [{ id: "1", setup, ...test }]);

  it("compares the table of the last statement", async () => {
    const table = { columns: ["name", "year"], rows: [["Ravi", 2026]] };
    const { results } = await ask(
      "select 1;\nselect name, YEAR(at) as year from people where mark < 80;",
      { expected: table },
    );
    expect(results).toMatchObject([{ outcome: "PASSED", table }]);
  });

  it("reads what a change has left", async () => {
    const { results } = await ask("delete from people where mark > 80", {
      readWith: "select name from people",
      expected: { columns: ["name"], rows: [["Ravi"]] },
    });
    expect(results).toMatchObject([{ outcome: "PASSED" }]);
  });

  it("names the line of a mistake", async () => {
    const { results } = await ask("select 1;\nselect nam from people", {
      expected: { columns: [], rows: [] },
    });
    expect(results).toMatchObject([
      {
        outcome: "CRASHED",
        stderr: expect.stringContaining("nam"),
        place: { file: "query.sql", line: 2 },
      },
    ]);
  });
});

describe.skipIf(isOff("c"))("the box around a program", () => {
  const says = async (code: string, tests = ADD.slice(0, 1)) => {
    const head = [
      ...["errno", "fcntl", "stdio", "string", "sys/socket"],
      ...["sys/stat", "unistd", "arpa/inet"],
    ].map((name) => `#include <${name}.h>`);
    const { compile, results } = await run(
      "c",
      `${head.join("\n")}\nint main() { ${code} }`,
      tests.map(({ id, stdin }) => ({ id, stdin })),
    );
    expect(compile?.notes.filter(({ isError }) => isError) ?? []).toEqual([]);
    return results;
  };

  it("gives no way out", async () => {
    const [result] = await says(`
      const char *closed[] = {"/work/main.c.new", "/dev/shm/a", "/tmp/a", "/a"};
      for (int i = 0; i < 4; i++)
        printf("%s ", open(closed[i], O_CREAT | O_WRONLY, 0600) < 0 ? "no" : closed[i]);
      printf("%s ", open("/proc/1/mem", O_RDONLY) < 0 ? "no" : "memory");
      printf("%s ", setuid(0) < 0 && getuid() ? "no" : "root");
      struct sockaddr_in to = {.sin_family = AF_INET, .sin_port = htons(53)};
      inet_pton(AF_INET, "1.1.1.1", &to.sin_addr);
      int s = socket(AF_INET, SOCK_STREAM, 0);
      printf("%s", connect(s, (void *)&to, sizeof to) < 0 ? "no" : "network");`);
    expect(result?.stdout).toBe("no no no no no no no");
  });

  it("leaves nothing for the next test", async () => {
    const results = await says(
      `printf("%s", access("left", F_OK) ? "clean" : "found");
      close(open("left", O_CREAT | O_WRONLY, 0600));
      mkdir("folder", 0);
      if (!fork()) { setsid(); sleep(50); }`,
      ADD,
    );
    expect(results.map(({ stdout }) => stdout)).toEqual(["clean", "clean"]);
  });

  it("survives a program that only starts others", async () => {
    const results = await says(
      'int a; scanf("%d", &a); if (a == 5) for (;;) fork(); puts("ok");',
      [ADD[0]!, ADD[1]!, { ...ADD[0]!, id: "3" }],
    );
    expect(results.map(({ outcome }) => outcome)).toEqual([
      "RAN",
      "TOO_SLOW",
      "RAN",
    ]);
  });

  it("ends one that prints without end or only sleeps", async () => {
    expect(await says('for (;;) puts("x");')).toMatchObject([
      { outcome: "TOO_MUCH_OUTPUT" },
    ]);
    expect(await says("sleep(100);")).toMatchObject([{ outcome: "TOO_SLOW" }]);
  });
});
