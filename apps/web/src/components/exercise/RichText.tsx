import { Fragment, type ReactNode } from "react";

import { safeMarkdownUrl } from "@/components/markdown-safety";
import { lazy } from "@/lib/lazy";
import { cn } from "@tutly/utils";

const Formula = lazy(() => import("./Formula"), <span>…</span>);

/** What the text editor stores. */
export interface TextNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: TextNode[];
}

export const isRichText = (value: unknown): value is TextNode =>
  typeof value === "object" &&
  value !== null &&
  (value as TextNode).type === "doc";

/** `$x^2$` in a line, `$$x^2$$` on its own. "$5 and $6" is no formula. */
const FORMULA =
  /\$\$([^$]{1,2000})\$\$|(?<![\\$\w])\$(?!\s)([^$\n]{1,500}?)(?<![\s\\])\$(?![\d$])/g;

function withFormulas(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(FORMULA)) {
    parts.push(text.slice(end, match.index));
    parts.push(
      <Formula
        key={match.index}
        text={(match[1] ?? match[2])!}
        isBlock={match[1] !== undefined}
      />,
    );
    end = match.index + match[0].length;
  }
  return parts.length === 0 ? text : [...parts, text.slice(end)];
}

const attr = (node: { attrs?: Record<string, unknown> }, name: string) => {
  const value = node.attrs?.[name];
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : undefined;
};

function Words({ node }: { node: TextNode }) {
  const marks = node.marks ?? [];
  const isCode = marks.some(({ type }) => type === "code");
  const text = node.text ?? "";
  return marks.reduce<ReactNode>(
    (inner, mark) => {
      switch (mark.type) {
        case "bold":
          return <strong className="font-semibold">{inner}</strong>;
        case "italic":
          return <em>{inner}</em>;
        case "underline":
          return <u>{inner}</u>;
        case "strike":
          return <s>{inner}</s>;
        case "subscript":
          return <sub>{inner}</sub>;
        case "superscript":
          return <sup>{inner}</sup>;
        case "code":
          return (
            <code className="bg-soft rounded-[6px] px-1.25 py-px font-mono text-[0.9em] [font-variant-ligatures:none]">
              {inner}
            </code>
          );
        case "link": {
          const href = safeMarkdownUrl(attr(mark, "href") ?? "");
          return href ? (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-3"
            >
              {inner}
            </a>
          ) : (
            inner
          );
        }
        default:
          return inner;
      }
    },
    isCode ? text : withFormulas(text),
  );
}

const textOf = (node: TextNode): string =>
  node.text ?? (node.content ?? []).map(textOf).join("");

function Block({ node }: { node: TextNode }) {
  const children = (node.content ?? []).map((child, index) => (
    <Block key={index} node={child} />
  ));
  switch (node.type) {
    case "text":
      return <Words node={node} />;
    case "paragraph":
      return <p className="my-2.5 first:mt-0 [h3+&]:mt-0">{children}</p>;
    case "heading":
      return (
        <h3 className="mt-4.5 mb-1 text-[0.9375rem] font-semibold">
          {children}
        </h3>
      );
    case "bulletList":
      return <ul className="my-2 list-disc space-y-1 pl-5">{children}</ul>;
    case "orderedList":
      return (
        <ol
          start={Number(attr(node, "start") ?? 1)}
          className="my-2 list-decimal space-y-1 pl-5"
        >
          {children}
        </ol>
      );
    case "taskList":
      return <ul className="my-2 space-y-1">{children}</ul>;
    case "listItem":
    case "taskItem":
      return <li className="[&>p]:my-0">{children}</li>;
    case "codeBlock":
      return (
        <pre className="bg-panel my-2.5 overflow-x-auto rounded-xl px-3.5 py-2.5 font-mono text-[0.84375rem] leading-[1.6] [font-variant-ligatures:none]">
          {textOf(node)}
        </pre>
      );
    case "blockquote":
      return (
        <blockquote className="border-line text-muted-foreground my-2.5 border-l-3 pl-3.5">
          {children}
        </blockquote>
      );
    case "horizontalRule":
      return <hr className="border-line my-4" />;
    case "hardBreak":
      return <br />;
    case "image":
    case "imageResize": {
      const src = safeMarkdownUrl(attr(node, "src") ?? "");
      return src ? (
        <img
          src={src}
          alt={attr(node, "alt") ?? ""}
          loading="lazy"
          className="my-3 max-w-full rounded-xl"
          style={{ width: Number(attr(node, "width")) || undefined }}
        />
      ) : null;
    }
    case "table":
      return (
        <div className="my-3 overflow-x-auto">
          <table className="text-small">
            <tbody>{children}</tbody>
          </table>
        </div>
      );
    case "tableRow":
      return <tr className="border-line border-b">{children}</tr>;
    case "tableHeader":
      return (
        <th className="text-muted-foreground py-1.5 pr-4 text-left font-medium [&>p]:my-0">
          {children}
        </th>
      );
    case "tableCell":
      return <td className="py-1.5 pr-4 [&>p]:my-0">{children}</td>;
    default:
      return <Fragment>{children}</Fragment>;
  }
}

/** Shows a written text without loading the text editor. */
export function RichText({
  value,
  className,
}: {
  value: TextNode;
  className?: string;
}) {
  return (
    <div className={cn("leading-[1.6] break-words", className)}>
      <Block node={value} />
    </div>
  );
}
