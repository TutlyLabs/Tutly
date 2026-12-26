type Rule = [RegExp, unknown];
interface Language {
  tokenizer: { common: unknown[] } & Record<string, unknown>;
}

const NAME = String.raw`[a-zA-Z_$][\w$]*`;
const unlessKeyword = (token: string) => ({
  cases: { "@keywords": "keyword", "@default": token },
});

/** What the phone tells apart in a script, and this editor does not. */
export const RULES: Rule[] = [
  [/(?:true|false|null)(?![\w$])/, "number"],
  // Before the tags, so that `a<b` and `Array<string>` are none.
  [
    new RegExp(`(${NAME})(<)(?=[\\w$])`),
    [unlessKeyword("identifier"), "delimiter"],
  ],
  [/(<\/?)([a-zA-Z][\w.:-]*)/, ["delimiter", "tag"]],
  [/[a-zA-Z_][\w-]*(?==["'{])/, "attribute.name"],
  [/\.\.\./, "delimiter"],
  [new RegExp(`(\\.)(${NAME})`), ["delimiter", "attribute.name"]],
  [new RegExp(`${NAME}(?=\\s*\\(|:(?!:))`), unlessKeyword("attribute.name")],
];

export const withTags = (language: Language): Language => ({
  ...language,
  tokenizer: {
    ...language.tokenizer,
    common: [...RULES, ...language.tokenizer.common],
  },
});

let isDone = false;

/** Colours scripts with tags like the editor on a phone. */
export function colourLikeThePhone(monaco: any) {
  if (isDone) return;
  isDone = true;
  for (const { id, loader } of monaco.languages.getLanguages()) {
    if (!loader || !["javascript", "typescript"].includes(id)) continue;
    void loader()
      .then(({ language }: { language: Language }) =>
        monaco.languages.setMonarchTokensProvider(id, withTags(language)),
      )
      // Without it the colours are the usual ones.
      .catch(() => undefined);
  }
}
