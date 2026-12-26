"use client";

import "katex/dist/katex.min.css";

import { renderToString } from "katex";
import { useMemo } from "react";

/** The library escapes the text itself and may not make links or load things. */
export default function Formula({
  text,
  isBlock,
}: {
  text: string;
  isBlock: boolean;
}) {
  const html = useMemo(
    () =>
      renderToString(text, {
        displayMode: isBlock,
        throwOnError: false,
        trust: false,
        maxSize: 20,
        maxExpand: 200,
      }),
    [text, isBlock],
  );
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
