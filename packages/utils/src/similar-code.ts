import type { Language } from "./code-run";

export interface WrittenCode {
  id: string;
  language: Language;
  code: string;
}

export interface SimilarGroup {
  language: Language;
  /** The two that are most alike come first. */
  ids: string[];
  /** Of the two that are most alike, from 0 to 1. */
  share: number;
  /** The names in the code are the same as well. */
  sameNames: boolean;
}

/** So many tokens in a row count as one step. */
const STEP = 10;
/** With fewer steps there are too few ways to write a solution. */
const FEWEST_STEPS = 25;
const LEAST_SHARE = 0.8;
/** Of steps that few others have. Below it, two look alike by chance. */
const LEAST_EVIDENCE = 30;
const MOST_TO_FOLLOW = 30;
const FEWEST_TO_FOLLOW = 5;
/** In a small group a step that two share says as much as in one of this size. */
const SMALL_GROUP = 20;
/** A step of more students than this is the usual way to do it. */
const usual = (students: number) => Math.max(8, students / 10);

const KEYWORDS = new Set(
  `and as async await bool boolean break by byte case catch char class const
  continue def default defer delete distinct do double elif else end enum except
  extends extern false final finally float for foreach from func function go
  goto group having if implements import in inner insert int interface into is
  join lambda left let limit long map namespace new nil none not null on or
  order outer package pass print private protected public raise range record
  return select self short signed sizeof static string struct super switch
  template then this throw throws true try type typedef typename union unsigned
  update using values var void when where while with yield`.split(/\s+/),
);

const LINE_NOTE: Record<Language, string> = {
  c: "\\/\\/",
  cpp: "\\/\\/",
  java: "\\/\\/",
  javascript: "\\/\\/",
  go: "\\/\\/",
  python: "#",
  sql: "--",
};

interface Token {
  text: string;
  line: number;
}

/** The code without its spaces and remarks. */
function tokensOf(code: string, language: Language): Token[] {
  const pattern = new RegExp(
    [
      `(?<note>${LINE_NOTE[language]}[^\\n]*${language === "python" ? "" : "|\\/\\*[\\s\\S]*?\\*\\/"})`,
      `(?<text>"""[\\s\\S]*?"""|'''[\\s\\S]*?'''|"(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)`,
      `(?<word>[\\p{L}_$][\\p{L}\\p{N}_$]*|\\p{N}[\\p{N}.]*)`,
      `(?<sign>[^\\s])`,
    ].join("|"),
    "gu",
  );
  const tokens: Token[] = [];
  let line = 1;
  let at = 0;
  for (const match of code.matchAll(pattern)) {
    for (; at < match.index; at++) if (code[at] === "\n") line++;
    if (match.groups!.note === undefined) tokens.push({ text: match[0], line });
  }
  return tokens;
}

/** What stays the same when somebody gives everything another name. */
function plain(text: string) {
  if (/^["'`]/.test(text)) return '"';
  if (!/^[\p{L}_$]/u.test(text)) return text;
  return KEYWORDS.has(text.toLowerCase()) ? text.toLowerCase() : "name";
}

function hashOf(text: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash;
}

/** One number for every few tokens in a row, which is quick to compare. */
function stepsOf(words: string[], length = STEP): number[] {
  const hashes = words.map(hashOf);
  const steps: number[] = [];
  for (let i = 0; i + length <= hashes.length; i++) {
    let step = 0;
    for (let k = i; k < i + length; k++)
      step = Math.imul(step ^ hashes[k]!, 0x5bd1e995) + (step >>> 15);
    steps.push(step >>> 2);
  }
  return steps;
}

interface Pair {
  ids: [string, string];
  share: number;
}

/** Everybody with the same text is one, so that a big group stays cheap. */
function findPairs(
  written: { id: string; steps: Set<number> }[],
  most: number,
): Pair[] {
  const students = Math.max(written.length, SMALL_GROUP);
  const same = new Map<string, { ids: string[]; steps: Set<number> }>();
  const sharers = new Map<number, number>();
  for (const { id, steps } of written) {
    const key = [...steps].join();
    const known = same.get(key);
    if (known) known.ids.push(id);
    else same.set(key, { ids: [id], steps });
    for (const step of steps) sharers.set(step, (sharers.get(step) ?? 0) + 1);
  }
  const weightOf = (step: number) => {
    const count = sharers.get(step)!;
    return count > most ? 0 : Math.log((students + 1) / count);
  };
  const texts = [...same.values()].map(({ ids, steps }) => {
    const rare = new Set([...steps].filter((step) => weightOf(step) > 0));
    const weight = [...rare].reduce((sum, step) => sum + weightOf(step), 0);
    return { ids, rare, weight };
  });

  const pairs: Pair[] = [];
  const byStep = new Map<number, number[]>();
  texts.forEach(({ ids, rare, weight }, index) => {
    if (rare.size < FEWEST_STEPS || weight < LEAST_EVIDENCE) return;
    for (const other of ids.slice(1))
      pairs.push({ ids: [ids[0]!, other], share: 1 });

    // Steps of many only cost time here: two that are alike share others too.
    const met = new Map<number, number>();
    for (const step of rare) {
      const earlier = byStep.get(step);
      if (!earlier) byStep.set(step, [index]);
      else {
        if (earlier.length <= MOST_TO_FOLLOW)
          for (const other of earlier)
            met.set(other, (met.get(other) ?? 0) + 1);
        earlier.push(index);
      }
    }
    for (const [at, count] of met) {
      const other = texts[at]!;
      const lighter = Math.min(weight, other.weight);
      const heavier = Math.max(weight, other.weight);
      if (count < FEWEST_TO_FOLLOW || lighter < heavier / 2) continue;
      let [shared, steps] = [0, 0];
      for (const step of rare)
        if (other.rare.has(step)) {
          shared += weightOf(step);
          steps++;
        }
      const share = shared / lighter;
      if (
        share >= LEAST_SHARE &&
        steps >= FEWEST_STEPS &&
        shared >= LEAST_EVIDENCE
      )
        pairs.push({ ids: [other.ids[0]!, ids[0]!], share });
    }
  });
  return pairs;
}

/**
 * Solutions that are more alike than chance explains. What the page gave
 * everybody does not count, nor does the way most students took.
 */
export function findSimilarCode(
  written: readonly WrittenCode[],
  starters: Partial<Record<Language, string>> = {},
): SimilarGroup[] {
  const languages = [...new Set(written.map(({ language }) => language))];
  return languages
    .flatMap((language) =>
      groupsIn(language, written, starters[language] ?? ""),
    )
    .sort(
      (a, b) =>
        Number(b.sameNames) - Number(a.sameNames) ||
        b.share - a.share ||
        b.ids.length - a.ids.length,
    );
}

function groupsIn(
  language: Language,
  written: readonly WrittenCode[],
  starter: string,
): SimilarGroup[] {
  const codes = written
    .filter((one) => one.language === language)
    .map(({ id, code }) => ({ id, words: wordsOf(code) }));
  const given = wordsOf(starter);
  function wordsOf(code: string) {
    return tokensOf(code, language).map(({ text }) => text);
  }
  const pairsBy = (nameOf: (text: string) => string, most: number) => {
    const known = new Set(stepsOf(given.map(nameOf)));
    return findPairs(
      codes.map(({ id, words }) => ({
        id,
        steps: new Set(
          stepsOf(words.map(nameOf)).filter((step) => !known.has(step)),
        ),
      })),
      most,
    );
  };

  const named = pairsBy((text) => text, Infinity);
  const renamed = pairsBy(plain, usual(codes.length));
  const pairs = [
    ...named.map((pair) => ({ ...pair, sameNames: true })),
    ...renamed.map((pair) => ({ ...pair, sameNames: false })),
  ].sort((a, b) => b.share - a.share);

  const groupOf = new Map<string, SimilarGroup>();
  for (const { ids, share, sameNames } of pairs) {
    const [a, b] = ids.map((id) => groupOf.get(id));
    if (a && a === b) {
      a.sameNames ||= sameNames;
      continue;
    }
    const group = {
      language,
      ids: [...new Set([...(a?.ids ?? []), ...(b?.ids ?? []), ...ids])],
      share: Math.max(a?.share ?? 0, b?.share ?? 0, share),
      sameNames: sameNames || !!a?.sameNames || !!b?.sameNames,
    };
    for (const id of group.ids) groupOf.set(id, group);
  }
  return [...new Set(groupOf.values())];
}

/** The lines of both that do the same, whatever the names are. */
export function similarLines(
  language: Language,
  ...codes: [string, string]
): [Set<number>, Set<number>] {
  const LENGTH = 6;
  const both = codes.map((code) => {
    const tokens = tokensOf(code, language);
    return {
      tokens,
      steps: stepsOf(
        tokens.map(({ text }) => plain(text)),
        LENGTH,
      ),
    };
  });
  const linesOf = (side: number) => {
    const others = new Set(both[1 - side]!.steps);
    const { tokens, steps } = both[side]!;
    const alike = new Set<Token>();
    steps.forEach((step, i) => {
      if (others.has(step))
        for (const token of tokens.slice(i, i + LENGTH)) alike.add(token);
    });
    const on = (line: number, list: Iterable<Token>) =>
      [...list].filter((token) => token.line === line).length;
    // Not a line whose end only leads into the next one.
    return new Set(
      [...new Set(tokens.map(({ line }) => line))].filter(
        (line) => on(line, alike) > on(line, tokens) / 2,
      ),
    );
  };
  return [linesOf(0), linesOf(1)];
}
