import type { ReactNode } from "react";
import Link from "next/link";

import { CodeBlock } from "@/components/CodeBlock";
import { profilePath, profileTarget } from "@/lib/profile-path";

import type { Part } from "./text";
import { readMessage } from "./text";

function Piece({ kind, text }: Part) {
  if (kind === "text") return text;
  if (kind === "code") {
    return (
      <code className="bg-foreground/8 rounded-md px-1.25 py-0.5 font-mono text-[0.86em]">
        {text}
      </code>
    );
  }
  const className = "font-medium underline underline-offset-3";
  if (kind === "mention") {
    return (
      <Link
        href={profilePath(text)}
        target={profileTarget}
        className="font-semibold underline-offset-3 hover:underline"
      >
        @{text}
      </Link>
    );
  }
  return (
    <a
      href={text}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {text.replace(/^https?:\/\/(www\.)?/, "")}
    </a>
  );
}

/** Everything in one line, for a heading. */
export const MessageLine = ({ content }: { content: string }) =>
  readMessage(content).flatMap<ReactNode>((block, index) =>
    block.kind === "code"
      ? block.text
      : block.parts.map((part, at) => (
          <Piece key={`${index} ${at}`} {...part} />
        )),
  );

export function MessageText({ content }: { content: string }) {
  return readMessage(content).map((block, index) =>
    block.kind === "code" ? (
      <CodeBlock key={index} isDark className="my-1 first:mt-0 last:mb-0">
        <pre className="look:my-0 look:pointer-coarse:pr-11 my-1 overflow-x-auto rounded-[0.625rem] bg-[#1a1a1a] px-3 py-2.25 font-mono text-[0.8125rem] leading-[1.5] text-[#e6e6e6] first:mt-0 last:mb-0 max-md:text-xs max-md:break-words max-md:whitespace-pre-wrap dark:bg-[#141414]">
          {block.text}
        </pre>
      </CodeBlock>
    ) : (
      <p key={index} className="break-words whitespace-pre-wrap">
        {block.parts.map((part, at) => (
          <Piece key={at} {...part} />
        ))}
      </p>
    ),
  );
}
