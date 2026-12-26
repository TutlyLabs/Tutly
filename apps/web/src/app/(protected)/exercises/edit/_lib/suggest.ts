import {
  partsOf,
  readArguments,
  type Signature,
  writeValue,
} from "@tutly/utils/code-functions";

export interface Suggestion {
  name: string;
  input: string;
}

const MANY = 100_000;
/** For lists of lists and texts, which take more room. */
const SOME = 2_000;
const LARGE = 1_000_000_000;

/** The same numbers every time, so a test never changes by itself. */
const spread = (count: number, range: number, from = 0) => {
  let seed = 7;
  return Array.from({ length: count }, () => {
    seed = (seed * 48271) % 2147483647;
    return from + (seed % range);
  });
};

const isNumber = (word: string) => /^-?\d+$/.test(word);
const wordsOf = (line: string) => line.trim().split(/\s+/).filter(Boolean);

/** Ordinary numbers around those of the example. */
const rangeOf = (numbers: number[]) => {
  const low = Math.min(...numbers, 1);
  return { low, size: Math.max(...numbers, 10) - low + 1 };
};

function listCases(numbers: number[]): [string, number[]][] {
  const { low, size } = rangeOf(numbers);
  const [first = 5] = numbers;
  const some = numbers.length > 1 ? numbers : [3, 9, 1, 7];
  return [
    ["One number", [first]],
    ["All the same", some.map(() => first)],
    ["Always falling", [...new Set(some)].sort((a, b) => b - a)],
    ["Below zero", some.map((value) => -Math.abs(value) - 1)],
    [`${MANY.toLocaleString("en-IN")} numbers`, spread(MANY, size, low)],
  ];
}

/** What is easily forgotten, in the shape of the inputs that are there. */
function forProgram(inputs: string[]): Suggestion[] {
  const example = inputs.find((input) => input.trim());
  if (!example) return [];
  const lines = example.replace(/\r/g, "").trimEnd().split("\n");
  const [first = "", second] = lines;
  const words = lines.map(wordsOf);
  const allNumbers = words.every((line) => line.every(isNumber));

  // How many there are, then the numbers.
  if (
    allNumbers &&
    lines.length === 2 &&
    words[0]!.length === 1 &&
    words[1]!.length === Number(first)
  ) {
    return [
      { name: "Nothing", input: "0" },
      ...listCases(wordsOf(second!).map(Number)).map(([name, list]) => ({
        name,
        input: `${list.length}\n${list.join(" ")}`,
      })),
    ];
  }
  if (lines.length !== 1) return [];
  if (allNumbers && words[0]!.length > 0) {
    const all = (value: number) => words[0]!.map(() => value).join(" ");
    return [
      { name: "Zero", input: all(0) },
      { name: "One", input: all(1) },
      { name: "Below zero", input: all(-7) },
      { name: "Very large", input: all(LARGE) },
    ];
  }
  return [
    { name: "One letter", input: "a" },
    { name: "Capital letters", input: first.toUpperCase() },
    { name: "Several words", input: "two  spaces and a dot." },
    { name: "Very long", input: "abcde".repeat(SOME) },
  ];
}

function forFunction(signature: Signature, inputs: string[]): Suggestion[] {
  const example = inputs
    .map((input) => readArguments(signature, input))
    .find((read) => "values" in read);
  if (!example || !("values" in example)) return [];
  const { values } = example;
  const types = signature.params.map(({ type }) => partsOf(type));

  const vary = (
    name: string,
    change: (value: unknown, base: string, depth: number) => unknown,
  ): Suggestion => ({
    name,
    input: values
      .map((value, index) =>
        writeValue(change(value, types[index]!.base, types[index]!.depth)),
      )
      .join("\n"),
  });
  const isCount = (base: string) => base === "int" || base === "long";
  const lists = types.some(({ depth }) => depth > 0);
  const numbers = types.some(
    ({ base }) => base !== "string" && base !== "bool",
  );
  const texts = types.some(({ base, depth }) => base === "string" && !depth);
  const map = (value: unknown, change: (item: number) => number): unknown =>
    Array.isArray(value)
      ? value.map((item) => map(item, change))
      : typeof value === "number"
        ? change(value)
        : value;

  return [
    ...(lists
      ? [
          vary("Nothing in it", (value, _, depth) => (depth ? [] : value)),
          vary("One item", (value, _, depth) =>
            depth ? (value as unknown[]).slice(0, 1) : value,
          ),
          vary("All the same", (value, _, depth) =>
            depth ? (value as unknown[]).map((_, __, all) => all[0]) : value,
          ),
          vary("The other way round", (value, _, depth) =>
            depth ? [...(value as unknown[])].reverse() : value,
          ),
          vary(`${MANY.toLocaleString("en-IN")} items`, (value, base, depth) =>
            depth === 1 && isCount(base)
              ? spread(MANY, 1000, 1)
              : depth
                ? Array.from(
                    { length: SOME },
                    (_, index) =>
                      (value as unknown[])[
                        index % Math.max((value as unknown[]).length, 1)
                      ],
                  ).filter((item) => item !== undefined)
                : value,
          ),
        ]
      : []),
    ...(texts
      ? [
          vary("Empty text", (value, base, depth) =>
            base === "string" && !depth ? "" : value,
          ),
          vary("Very long text", (value, base, depth) =>
            base === "string" && !depth ? "abcde".repeat(SOME) : value,
          ),
        ]
      : []),
    ...(numbers
      ? [
          vary("Zero", (value) => map(value, () => 0)),
          vary("Below zero", (value) => map(value, (n) => -Math.abs(n) - 1)),
        ]
      : []),
  ];
}

/** Only new ones, and no two alike. */
export function suggestInputs(
  signature: Signature | null,
  inputs: string[],
): Suggestion[] {
  const known = new Set(inputs.map((input) => input.trimEnd()));
  const all = signature ? forFunction(signature, inputs) : forProgram(inputs);
  return all.filter(({ input }) => {
    if (known.has(input.trimEnd())) return false;
    known.add(input.trimEnd());
    return true;
  });
}
