const SIGNS: Record<string, string> = {
  html: "<>/=\"'!-&;",
  css: "{}:;#.()-%",
  script: "(){}[]=>;\"'`.",
  json: '{}[]":,',
};

const KINDS: [RegExp, string][] = [
  [/\.(html?|vue|svelte|svg|xml)$/, "html"],
  [/\.(css|scss|less)$/, "css"],
  [/\.json$/, "json"],
  [/\.[cm]?[jt]sx?$/, "script"],
];

export const kindOfFile = (path: string) =>
  KINDS.find(([ending]) => ending.test(path))?.[1] ?? "script";

/** The signs that phones hide behind other keys. */
export const signsFor = (path: string) => [...(SIGNS[kindOfFile(path)] ?? "")];
