import { describe, expect, it } from "vitest";

import type { Language } from "./code-run";
import { findSimilarCode, similarLines } from "./similar-code";

const climb = (
  [list, best, now, i]: string[],
  { note = "", compare = ">" } = {},
) => `#include <stdio.h>
${note}
int main() {
  int n, ${list}[100000];
  scanf("%d", &n);
  for (int ${i} = 0; ${i} < n; ${i}++) scanf("%d", &${list}[${i}]);
  int ${best} = n > 0, ${now} = 1;
  for (int ${i} = 1; ${i} < n; ${i}++) {
    ${now} = ${list}[${i}] ${compare} ${list}[${i} - 1] ? ${now} + 1 : 1;
    if (${now} > ${best}) ${best} = ${now};
  }
  printf("%d\\n", ${best});
  return 0;
}`;

const NAMES = ["steps", "best", "now", "i"];

const OTHER = `#include <stdio.h>
#include <stdlib.h>
static int longest(const int *from, const int *to) {
  int most = 0;
  while (from < to) {
    const int *end = from + 1;
    while (end < to && *end > end[-1]) end++;
    if (end - from > most) most = (int)(end - from);
    from = end;
  }
  return most;
}
int main(void) {
  int n;
  if (scanf("%d", &n) != 1) return 1;
  int *heights = malloc(sizeof(int) * (n + 1));
  for (int k = 0; k < n; k++) scanf("%d", heights + k);
  printf("%d", longest(heights, heights + n));
  free(heights);
}`;

const THIRD = `#include <stdio.h>
int main() {
  long total, value, before = -1;
  int length[2] = {0, 0};
  scanf("%ld", &total);
  do {
    if (total-- == 0) break;
    scanf("%ld", &value);
    length[1] = before < value && before != -1 ? length[1] + 1 : 1;
    length[0] = length[0] < length[1] ? length[1] : length[0];
    before = value;
  } while (total > 0);
  printf("%d", length[0]);
}`;

const all = (codes: string[], language: Language = "c") =>
  codes.map((code, index) => ({ id: String(index), language, code }));

/** Everybody else, each in a way of their own. */
const crowd = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    OTHER.replace("from + 1", `from + 1 + ${index} * 0`).replace(
      "return most;",
      Array.from(
        { length: 4 },
        (_, line) =>
          `if (most ${"<>"[(index + line) % 2]} ${index * 7 + line}) { most ${"+-*"[(index + line) % 3]}= ${index}; } else while (n${index}(${line})) most++;`,
      ).join("\n") + "return most;",
    ),
  );

describe("similar solutions", () => {
  it("finds the same code with other names, spaces and remarks", () => {
    const groups = findSimilarCode(
      all([
        climb(NAMES),
        OTHER,
        climb(["a", "b", "c", "j"], { note: "/* all mine */" }).replace(
          /\n +/g,
          "\n\t",
        ),
      ]),
    );
    expect(groups).toMatchObject([
      { language: "c", ids: ["0", "2"], share: 1, sameNames: false },
    ]);
  });

  it("says when the names are the same as well", () => {
    const [group] = findSimilarCode(
      all([
        climb(NAMES),
        OTHER,
        climb(NAMES, { note: "// changed", compare: ">=" }),
      ]),
    );
    expect(group).toMatchObject({ ids: ["0", "2"], sameNames: true });
    expect(group!.share).toBeGreaterThan(0.8);
    expect(group!.share).toBeLessThan(1);
  });

  it("leaves different solutions alone", () => {
    expect(findSimilarCode(all([climb(NAMES), OTHER]))).toEqual([]);
  });

  it("leaves short solutions alone, there are few ways to write them", () => {
    const short = "a, b = map(int, input().split())\nprint(a + b)";
    expect(findSimilarCode(all([short, short, short], "python"))).toEqual([]);
  });

  it("does not count what the page gave everybody", () => {
    const given = climb(NAMES);
    expect(
      findSimilarCode(
        all([`${given}\n// one`, `${given}\nint two() { return 2; }`]),
        { c: given },
      ),
    ).toEqual([]);
  });

  it("does not count the usual way, but keeps a small group in it", () => {
    const usual = Array.from({ length: 30 }, (_, index) =>
      climb([`list${index}`, `best${index}`, `now${index}`, `i${index}`]),
    );
    const pair = [THIRD, THIRD.split("before").join("last")];
    const groups = findSimilarCode(all([...usual, ...pair, ...crowd(20)]));
    expect(groups.map(({ ids }) => ids.sort())).toEqual([["30", "31"]]);
  });

  it("compares only within one language, and puts friends of friends together", () => {
    const codes = [
      ...all([climb(NAMES), climb(["a", "b", "c", "d"]), OTHER]),
      { id: "cpp", language: "cpp" as const, code: climb(NAMES) },
      { id: "3", language: "c" as const, code: climb(["x", "y", "z", "w"]) },
    ];
    expect(findSimilarCode(codes).map(({ ids }) => ids.sort())).toEqual([
      ["0", "1", "3"],
    ]);
  });

  it("is quick for a whole college", () => {
    const codes = all(crowd(600));
    const from = process.cpuUsage();
    findSimilarCode(codes);
    // Its own work, so a busy machine changes nothing.
    expect(process.cpuUsage(from).user / 1000).toBeLessThan(2500);
  });
});

describe("the lines that are alike", () => {
  it("marks them on both sides, whatever the names", () => {
    const own = "int main() {\n  int a = 1;\n  while (a < 9) a = a * 2;\n}";
    const other =
      '// hello\nint main() {\n  puts("new");\n  while (value < 9) value = value * 2;\n}';
    const [left, right] = similarLines("c", own, other);
    expect(left.has(3)).toBe(true);
    expect(right.has(4)).toBe(true);
    expect(right.has(1)).toBe(false);
    expect(right.has(3)).toBe(false);
  });
});
