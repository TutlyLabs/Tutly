/** One signature for every language. */
export interface Signature {
  name: string;
  params: { name: string; type: ValueType }[];
  /** `null`: the function returns nothing and changes its first parameter. */
  returns: ValueType | null;
}

export const BASE_TYPES = ["int", "long", "double", "bool", "string"] as const;
export type BaseType = (typeof BASE_TYPES)[number];
export type ValueType = `${BaseType}${"" | "[]" | "[][]"}`;

export const VALUE_TYPES = ["", "[]", "[][]"].flatMap((list) =>
  BASE_TYPES.map((base) => `${base}${list}` as ValueType),
);

export function partsOf(type: ValueType): { base: BaseType; depth: number } {
  const depth = (type.match(/\[\]/g) ?? []).length;
  return { base: type.slice(0, type.length - depth * 2) as BaseType, depth };
}

/** What a function gives back: a value, or its changed first parameter. */
export const answerType = ({ returns, params }: Signature): ValueType =>
  returns ?? params[0]!.type;

/** Taken in at least one of the languages, or used by our main file. */
const TAKEN = new Set(
  `abstract and any as assert async auto await bool boolean break byte case catch
  chan char class const constexpr continue def default defer del delete do double
  elif else enum except explicit export extends extern false final finally float
  for friend from func function global go goto if implements import in inline
  input instanceof int interface is lambda len let list long main make map
  namespace native new nil None nonlocal not null operator or package pass print
  private protected public raise range register return returnColumnSizes
  returnSize select short signed sizeof static strictfp string struct super
  switch synchronized template this throw throws transient true try type typedef
  typename union unsigned using var virtual void volatile while with yield`.split(
    /\s+/,
  ),
);

export const isUsableName = (name: string) =>
  /^[a-zA-Z][a-zA-Z0-9]{0,39}$/.test(name) &&
  !TAKEN.has(name) &&
  !/^tutly/i.test(name);

/** What is wrong with a signature, for the teacher who writes it. */
export function problemOf({ name, params, returns }: Signature): string | null {
  if (!isUsableName(name)) return "Choose another name for the function.";
  const names = params.map((param) => param.name);
  const bad = names.find((param) => !isUsableName(param) || param === name);
  if (bad !== undefined)
    return bad ? `Choose another name for ${bad}.` : "A parameter has no name.";
  if (new Set(names).size < names.length)
    return "Two parameters have the same name.";
  if (!returns && !params[0]?.type.endsWith("[]"))
    return "A function that returns nothing needs a list as its first parameter.";
  return null;
}

const TYPE_NAMES: Record<BaseType, [one: string, many: string]> = {
  int: ["a whole number", "whole numbers"],
  long: ["a whole number", "whole numbers"],
  double: ["a number", "numbers"],
  bool: ["true or false", "true or false"],
  string: ["a text in quotes", "texts in quotes"],
};

export function describeType(type: ValueType): string {
  const { base, depth } = partsOf(type);
  const [one, many] = TYPE_NAMES[base];
  return depth === 0
    ? one
    : depth === 1
      ? `a list of ${many}`
      : `a list of lists of ${many}`;
}

const MAX_INT = 2 ** 31 - 1;

function isOfType(value: unknown, base: BaseType, depth: number): boolean {
  if (depth > 0)
    return (
      Array.isArray(value) &&
      value.every((item) => isOfType(item, base, depth - 1))
    );
  switch (base) {
    case "int":
      return (
        Number.isInteger(value) &&
        (value as number) <= MAX_INT &&
        (value as number) >= -MAX_INT - 1
      );
    // Not beyond what JavaScript can count exactly.
    case "long":
      return Number.isSafeInteger(value);
    case "double":
      return typeof value === "number";
    case "bool":
      return typeof value === "boolean";
    case "string":
      return typeof value === "string";
  }
}

type Read = { value: unknown } | { problem: string };

/** Reads what a teacher or student typed for one value. */
export function readValue(text: string, type: ValueType): Read {
  const { base, depth } = partsOf(type);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    // Quotes are easy to forget when the whole value is one text.
    if (type !== "string" || /^\s*["[{]/.test(text))
      return { problem: `This has to be ${describeType(type)}.` };
    value = text;
  }
  if (type === "string" && typeof value !== "string") value = text.trim();
  return isOfType(value, base, depth)
    ? { value }
    : { problem: `This has to be ${describeType(type)}.` };
}

/** One value per line, in the order of the parameters. */
export type Arguments =
  | { values: unknown[] }
  | { problem: string; param: string };

export function readArguments({ params }: Signature, input: string): Arguments {
  const lines = input.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n");
  const values: unknown[] = [];
  for (const [index, { name, type }] of params.entries()) {
    const line = (lines[index] ?? "").replace(
      new RegExp(`^\\s*${name}\\s*=\\s*`),
      "",
    );
    const read = readValue(line, type);
    if ("problem" in read) return { problem: read.problem, param: name };
    values.push(read.value);
  }
  return { values };
}

/** How a value is stored and shown. */
export const writeValue = (value: unknown) => JSON.stringify(value);

const toHex = (text: string) =>
  [...new TextEncoder().encode(text)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

/**
 * What our main file reads: words separated by spaces. A list starts with its
 * length, a text is `s` and its bytes in hex, so no language needs a parser.
 */
export function toStdin(values: unknown[]): string {
  const wordsOf = (value: unknown): string[] => {
    if (Array.isArray(value))
      return [String(value.length), ...value.flatMap(wordsOf)];
    if (typeof value === "string") return [`s${toHex(value)}`];
    if (typeof value === "boolean") return [value ? "1" : "0"];
    return [String(value)];
  };
  return `${values.map((value) => wordsOf(value).join(" ")).join("\n")}\n`;
}
