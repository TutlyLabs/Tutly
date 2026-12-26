import { Fragment, type ReactNode } from "react";

import { safeMarkdownUrl } from "@/components/markdown-safety";
import { lazy } from "@/lib/lazy";
import { cn } from "@tutly/utils";

import type { Block, Inline } from "./question-text";
import { readBlocks } from "./question-text";

const Formula = lazy(() => import("../exercise/Formula"), <span>…</span>);

type Blank = (index: number) => ReactNode;

function Words({ parts, blank }: { parts: Inline[]; blank?: Blank }) {
  return parts.map((part, key) => {
    switch (part.type) {
      case "text":
        return <Fragment key={key}>{part.text}</Fragment>;
      case "bold":
        return (
          <b key={key} className="font-semibold">
            {part.text}
          </b>
        );
      case "italic":
        return <em key={key}>{part.text}</em>;
      case "code":
        return (
          <code
            key={key}
            className="bg-panel rounded-[6px] px-1.25 py-px font-mono text-[0.92em] [font-variant-ligatures:none]"
          >
            {part.text}
          </code>
        );
      case "formula":
        return <Formula key={key} text={part.text} isBlock={part.isBlock} />;
      case "image": {
        const src = safeMarkdownUrl(part.src);
        return src ? (
          <img
            key={key}
            src={src}
            alt={part.alt}
            className="my-2 block max-h-100 max-w-full rounded-xl"
          />
        ) : null;
      }
      case "blank":
        return (
          <Fragment key={key}>{blank ? blank(part.index) : "______"}</Fragment>
        );
    }
  });
}

function OneBlock({ block, blank }: { block: Block; blank?: Blank }) {
  if (block.type === "code")
    return (
      <pre className="bg-panel w-fit max-w-full min-w-full overflow-x-auto rounded-xl px-5 py-4 font-mono text-[0.9375rem] leading-[1.65] [font-variant-ligatures:none] md:min-w-95">
        {block.text}
      </pre>
    );
  if (block.type === "list")
    return (
      <ul className="list-disc space-y-1 pl-5">
        {block.items.map((parts, index) => (
          <li key={index}>
            <Words parts={parts} blank={blank} />
          </li>
        ))}
      </ul>
    );
  return (
    <p>
      {block.lines.map((parts, index) => (
        <Fragment key={index}>
          {index > 0 && <br />}
          <Words parts={parts} blank={blank} />
        </Fragment>
      ))}
    </p>
  );
}

/** The first sentence is the question, what follows belongs to it. */
export function QuestionText({
  text,
  blank,
  id,
}: {
  text: string;
  /** Draws the field for a blank. */
  blank?: Blank;
  id?: string;
}) {
  const blocks = readBlocks(text, blank !== undefined);
  const hasField = (block: Block) =>
    block.type !== "code" &&
    (block.type === "list" ? block.items : block.lines).some((parts) =>
      parts.some((part) => part.type === "blank"),
    );
  const [first, ...rest] = blocks;
  const isTitle = first?.type === "lines" && !hasField(first);
  const body = isTitle ? rest : blocks;
  return (
    <>
      <h1
        id={id}
        className={cn(
          "mt-2 text-xl leading-[1.35] font-semibold tracking-[-0.025em] text-pretty md:text-[1.375rem]",
          !isTitle && "sr-only",
        )}
      >
        {isTitle ? <OneBlock block={first} /> : "Fill in what is missing"}
      </h1>
      {body.length > 0 && (
        <div
          className={cn(
            "mt-5 space-y-4 text-[1.0625rem] leading-[1.6]",
            blank && "leading-[2.6] md:text-lg md:leading-[2.6]",
          )}
        >
          {body.map((block, index) => (
            <OneBlock key={index} block={block} blank={blank} />
          ))}
        </div>
      )}
    </>
  );
}

/** Code, lists and pictures of a question whose words stand in its title. */
export function QuestionBody({ text }: { text: string }) {
  const blocks = readBlocks(text).filter(
    (block) =>
      block.type === "code" ||
      (block.type === "lines" &&
        block.lines.some((parts) =>
          parts.some(({ type }) => type === "image" || type === "formula"),
        )),
  );
  if (blocks.length === 0) return null;
  return (
    <div className="mt-2.5 space-y-3">
      {blocks.map((block, index) => (
        <OneBlock key={index} block={block} />
      ))}
    </div>
  );
}

/** The text of an option, on one line where possible. */
export function OptionText({ text }: { text: string }) {
  return readBlocks(text).map((block, index) => (
    <OneBlock key={index} block={block} />
  ));
}
