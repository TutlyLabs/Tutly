import {
  LANGUAGES,
  type CodeResult,
  type Language,
  type TestResult,
} from "@tutly/utils/code-run";

/** What is wrong with a line, in our words where we have some. */
export interface Explained {
  line: number;
  /** Beside the line in the editor. */
  short: string;
  /** How to put it right, when a word of help fits. */
  more?: string;
  isError: boolean;
}

type Words = [short: string, more?: string];
type Rule = [message: RegExp, words: (match: RegExpExecArray) => Words];

const C_LIKE: Rule[] = [
  // The compiler names the line after the one where it is missing.
  [
    /expected ',' or ';' before/,
    () => [
      "A semicolon is missing before this",
      "Look at the end of the line above, too.",
    ],
  ],
  [
    /_M_range_check|out_of_range|basic_string::/,
    () => [
      "This place is past the end",
      "The first one is 0, so the last one is one less than the size.",
    ],
  ],
  [/what\(\):\s+sto\w+/, () => ["This text is not a number"]],
  [
    /expected '?;'?/,
    () => ["A semicolon is missing", "Every statement ends with one."],
  ],
  [
    /'(.+?)' (?:undeclared|was not declared)/,
    ([, n]) => [
      `${n} is not declared`,
      "Give it a type before you use it, and look at how it is spelled.",
    ],
  ],
  [
    /implicit declaration of function '(.+?)'/,
    ([, n]) => [
      `${n} is not known here`,
      "An #include at the top may be missing, or its name is spelled in another way.",
    ],
  ],
  [
    /expected (?:declaration or statement|'\}').*at end of input/,
    () => ["A } is missing at the end"],
  ],
  [/expected '\)'/, () => ["A ) is missing"]],
  [
    /(?:control reaches end|no return statement)/,
    () => ["This function ends without a return"],
  ],
  [
    /undefined reference to [`'](.+?)'/,
    ([, n]) => [
      `The function ${n} is missing`,
      "Its name has to stay as it was in the beginning.",
    ],
  ],
  [/missing terminating (["'])/, ([, q]) => [`The closing ${q} is missing`]],
  [
    /no such file or directory/i,
    () => ["This file does not exist here", "Look at the name after #include."],
  ],
  [
    /no match for 'operator(.+?)'/,
    ([, sign]) => [`${sign} does not work between these two`],
  ],
];

const RULES: Record<Language, Rule[]> = {
  python: [
    [
      /expected ':'/,
      () => [
        "A colon is missing at the end",
        "Python needs it after every if, else, for, while and def.",
      ],
    ],
    [/'(.)' was never closed/, ([, sign]) => [`This ${sign} is never closed`]],
    [/unmatched '(.)'/, ([, sign]) => [`This ${sign} was never opened`]],
    [
      /unterminated .*string literal|EOL while scanning/,
      () => ["The closing quote is missing"],
    ],
    [/unexpected indent/, () => ["This line starts too far to the right"]],
    [
      /expected an indented block/,
      () => [
        "This line has to be indented",
        "What belongs to if, for, while or def starts four spaces further in.",
      ],
    ],
    [
      /unindent does not match/,
      () => [
        "This line does not start below the others",
        "Lines that belong together start at the same place.",
      ],
    ],
    [/forgot a comma/, () => ["A comma may be missing"]],
    [/Maybe you meant '==' /, () => ["== compares, = gives a value"]],
    [
      /name '(.+?)' is not defined/,
      ([, n]) => [
        `${n} has no value yet`,
        "It is used before it gets one, or its name is spelled in another way.",
      ],
    ],
    [/list index out of range/, () => ["The list is shorter than that"]],
    [/division by zero/, () => ["This divides by zero"]],
    [
      /EOF when reading a line/,
      () => [
        "There is no more input to read",
        "Look at how many lines the input has.",
      ],
    ],
    [
      /invalid literal for int\(\) with base 10: (.+)/,
      ([, v]) => [
        `${v} is not a whole number`,
        "One line can hold several numbers: split it first.",
      ],
    ],
    [
      /maximum recursion depth/,
      () => ["The function calls itself without an end"],
    ],
    [
      /object is not callable/,
      () => [
        "This is a value, not a function",
        "Has a variable the name of a function, for example list or max?",
      ],
    ],
  ],
  javascript: [
    [/missing \) after/, () => ["A ) is missing"]],
    [/Unexpected end of input/, () => ["A } or ) is missing at the end"]],
    [
      /Unexpected token '(.+?)'/,
      ([, sign]) => [
        `${sign} does not fit here`,
        "Look at the end of the line above, too.",
      ],
    ],
    [
      /Invalid or unexpected token/,
      () => ["A quote or a sign does not fit here"],
    ],
    [
      /(\S+) is not defined/,
      ([, n]) => [
        `${n} does not exist`,
        "It is used before it is made, or its name is spelled in another way.",
      ],
    ],
    [/(\S+) is not a function/, ([, n]) => [`${n} is not a function`]],
    [
      /Cannot read propert.* of (undefined|null)/,
      ([, what]) => [
        `There is nothing here, it is ${what}`,
        "Look at what stands before the dot or the bracket.",
      ],
    ],
    [
      /Assignment to constant/,
      () => ["A const cannot change", "Use let for a value that changes."],
    ],
    [/'(.+?)' has already been declared/, ([, n]) => [`${n} exists already`]],
    [/Maximum call stack/, () => ["The function calls itself without an end"]],
  ],
  java: [
    [
      /'?;'? expected/,
      () => ["A semicolon is missing", "Every statement ends with one."],
    ],
    [/'?\)'? expected/, () => ["A ) is missing"]],
    [/reached end of file while parsing/, () => ["A } is missing at the end"]],
    [
      /cannot find symbol/,
      () => [
        "This name is not known here",
        "Look at how it is spelled, and whether an import is missing.",
      ],
    ],
    [/incompatible types: (.+)/, () => ["The type does not fit"]],
    [/missing return statement/, () => ["This method ends without a return"]],
    [
      /should be declared in a file named/,
      () => ["The class has to be called Main"],
    ],
    [/might not have been initialized/, () => ["This may have no value yet"]],
    [/ArrayIndexOutOfBounds/, () => ["The array is shorter than that"]],
    [
      /InputMismatch|NoSuchElement/,
      () => ["The input is not what is read here"],
    ],
    [/NullPointer/, () => ["There is nothing here, it is null"]],
    [/ArithmeticException: \/ by zero/, () => ["This divides by zero"]],
  ],
  go: [
    [
      /declared and not used: (\S+)|(\S+) declared (?:and|but) not used/,
      ([, a, b]) => [
        `${a ?? b} is never used`,
        "Go does not start with a variable that nobody reads.",
      ],
    ],
    [
      /"(.+?)" imported and not used/,
      ([, n]) => [`${n} is never used`, "Take it out of the import."],
    ],
    [/undefined: (\S+)/, ([, n]) => [`${n} is not known here`]],
    [/missing return/, () => ["This function ends without a return"]],
    [/mismatched types (.+)/, () => ["These two have different types"]],
    [/unexpected newline/, () => ["The line ends too early"]],
    [/index out of range/, () => ["The list is shorter than that"]],
    [/integer divide by zero/, () => ["This divides by zero"]],
  ],
  c: C_LIKE,
  cpp: C_LIKE,
  sql: [
    [/no such table: (.+)/, ([, n]) => [`There is no table ${n}`]],
    [
      /no such column: (.+)/,
      ([, n]) => [
        `There is no column ${n}`,
        "Look at the tables beside, and at how it is spelled.",
      ],
    ],
    [
      /ambiguous column name: (.+)/,
      ([, n]) => [
        `${n} is in more than one table`,
        "Write the table in front of it, with a dot.",
      ],
    ],
    [
      /near "(.+?)": syntax error/,
      ([, n]) => [
        `Something is wrong near ${n}`,
        "Look at what stands right before it.",
      ],
    ],
    [/incomplete input/, () => ["The statement is not finished"]],
    [
      /misuse of aggregate/,
      () => [
        "This cannot stand in WHERE",
        "Use HAVING for conditions on SUM, COUNT, MAX and the like.",
      ],
    ],
    [/no such function: (.+)/, ([, n]) => [`There is no function ${n}`]],
  ],
};

export function explain(
  language: Language,
  message: string,
): Omit<Explained, "line" | "isError"> {
  for (const [pattern, words] of RULES[language]) {
    const match = pattern.exec(message);
    if (!match) continue;
    const [short, more] = words(match);
    return { short, ...(more && { more }) };
  }
  const [first = message] = message.split("\n");
  return { short: first.replace(/^\w*(?:Error|Exception): /, "") };
}

/** The file the student writes in. Ours stands beside it for a function. */
export const ownFile = (kind: "PROGRAM" | "FUNCTION" | "SQL", l: Language) =>
  kind === "FUNCTION" ? LANGUAGES[l].functionFile : LANGUAGES[l].mainFile;

function lastWords(stderr: string) {
  const lines = stderr
    .trim()
    .split("\n")
    .filter((line) => !/^\s+at /.test(line));
  // Node can write what it knows about an error below its name.
  const named = lines.filter((line) => /^\w*Error\b/.test(line)).pop();
  return named ?? lines.pop() ?? "";
}

/** The lines to mark in the editor after a run. */
export function marksOf(
  language: Language,
  file: string,
  result: CodeResult | undefined,
): Explained[] {
  if (!result) return [];
  const notes = (result.compile?.notes ?? [])
    .filter((note) => note.file === file)
    .map(({ line, message, isError }) => ({
      line,
      isError,
      ...explain(language, message),
    }));
  const errors = notes.filter(({ isError }) => isError);
  if (result.status !== "DONE") return errors.length > 0 ? errors : notes;
  const crash = result.results.find(
    ({ outcome, place }) => outcome === "CRASHED" && place?.file === file,
  );
  return crash?.place
    ? [
        {
          line: crash.place.line,
          isError: true,
          ...explain(language, lastWords(crash.stderr ?? "")),
        },
      ]
    : [];
}

/** Programs that the system ends say nothing themselves, only a number. */
const ENDED: Record<number, string> = {
  134: "It ended itself, often after writing past the end of an array.",
  135: "It uses memory that is not its own.",
  136: "It divides by zero.",
  139: "It uses memory that is not its own: past the end of an array, behind an empty pointer, or in a function that calls itself without an end.",
};

export function crashWords(language: Language, result: TestResult): string {
  const { exitCode = 1, stderr = "" } = result;
  // Only a program that ends itself says why. Before the others it may have
  // printed something, but that is not the reason.
  const said = exitCode === 134 || !ENDED[exitCode] ? lastWords(stderr) : "";
  if (said) {
    const { short, more } = explain(language, said);
    return more ? `${short}. ${more}` : `${short}.`;
  }
  return (
    ENDED[exitCode] ?? `It ended with the number ${exitCode} instead of 0.`
  );
}
