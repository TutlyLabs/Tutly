"use client";

import { useSandpackConsole } from "@codesandbox/sandpack-react";
import { ChevronDown, RotateCw } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

import { formatArg } from "../ide/BottomPanel";
import { RELOAD_PREVIEW } from "../ide/PreviewPane";

export interface Line {
  id: string;
  isError: boolean;
  text: string;
}

const textOf = (parts: unknown[]) => parts.map(formatArg).join(" ");

/** What the page says, wherever it runs. */
export function useLines(
  own: { id: string; type: string; args: unknown[] }[],
): Line[] {
  const { logs } = useSandpackConsole({ resetOnPreviewRestart: true });
  return [
    ...own.map(({ id, type, args }) => ({
      id,
      isError: type === "error",
      text: textOf(args),
    })),
    ...logs.map(({ id, method, data }) => ({
      id,
      isError: method === "error",
      text: textOf(Array.isArray(data) ? data : [data]),
    })),
  ];
}

/** One line with the latest message, and all of them when it is opened. */
export function Logs({
  lines,
  isOpen,
  onToggle,
}: {
  lines: Line[];
  isOpen: boolean;
  onToggle: () => void;
}) {
  const last = lines.at(-1);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [lines.length, isOpen]);
  return (
    <section
      aria-label="Console"
      className={cn(
        "border-line bg-background flex shrink-0 flex-col border-t",
        isOpen && "h-2/5",
      )}
    >
      <div className="flex shrink-0 items-center pr-1.5">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="flex h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 pl-4 text-left"
        >
          <ChevronDown
            aria-hidden
            className={cn(
              "text-muted-foreground size-4 shrink-0 transition-transform duration-150",
              !isOpen && "rotate-180",
            )}
          />
          <span className="text-small font-medium">Console</span>
          {!isOpen && last && (
            <span
              className={cn(
                "text-muted-foreground min-w-0 truncate font-mono text-[0.8125rem]",
                last.isError && "text-danger",
              )}
            >
              {last.text}
            </span>
          )}
        </button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Start again"
          title="Start again"
          className="text-muted-foreground"
          onClick={() => window.dispatchEvent(new Event(RELOAD_PREVIEW))}
        >
          <RotateCw />
        </Button>
      </div>
      {isOpen &&
        (lines.length === 0 ? (
          <p className="text-muted-foreground text-small px-4 pb-4">
            Nothing yet. console.log writes here.
          </p>
        ) : (
          <ol
            ref={list}
            className="divide-line min-h-0 flex-1 divide-y overflow-y-auto px-4 pb-3 font-mono text-[0.8125rem] leading-relaxed"
          >
            {lines.map(({ id, isError, text }) => (
              <li
                key={id}
                className={cn(
                  "py-1.5 break-words whitespace-pre-wrap",
                  isError && "text-danger",
                )}
              >
                {text}
              </li>
            ))}
          </ol>
        ))}
    </section>
  );
}
