import { useMemo } from "react";

import { tokensOf, type CodeFile, type Token } from "./code";

const COLORS: Record<NonNullable<Token>, string> = {
  word: "text-[#c792ea]",
  text: "text-[#a5d6a7]",
  call: "text-[#82aaff]",
  note: "text-[#8c8c8c]",
};

/** Code in colour, for a dark area. */
export function CodeText({ file }: { file: CodeFile }) {
  const tokens = useMemo(() => tokensOf(file), [file]);
  return tokens.map(([kind, text], index) =>
    kind ? (
      <span key={index} className={COLORS[kind]}>
        {text}
      </span>
    ) : (
      text
    ),
  );
}
