import { useRef } from "react";

import { cn } from "@tutly/utils";

import type { Line } from "./use-line";
import { marksOf } from "./use-line";

/** A text field that marks the words it has understood, while one types. */
export function LineInput({
  line: { text, setText, line },
  className,
  ...props
}: { line: Line } & Omit<
  React.ComponentProps<"input">,
  "value" | "onChange" | "onScroll"
>) {
  const marks = useRef<HTMLDivElement>(null);
  let from = 0;
  const pieces = marksOf(text, line.found).flatMap(({ start, end }) => {
    const plain = text.slice(from, start);
    from = end;
    return [
      <span key={`${start}-`}>{plain}</span>,
      <mark
        key={start}
        className="bg-track rounded-[3px] text-transparent shadow-[0_0_0_3px_var(--track)]"
      >
        {text.slice(start, end)}
      </mark>,
    ];
  });
  return (
    <span className="relative block min-w-0 flex-1">
      <span
        ref={marks}
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre text-transparent",
          className,
        )}
      >
        <span>{pieces}</span>
      </span>
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        onScroll={({ currentTarget }) => {
          if (marks.current)
            marks.current.scrollLeft = currentTarget.scrollLeft;
        }}
        autoComplete="off"
        autoCapitalize="sentences"
        enterKeyHint="done"
        maxLength={300}
        {...props}
        className={cn(
          "placeholder:text-muted-foreground relative block w-full bg-transparent outline-none!",
          className,
        )}
      />
    </span>
  );
}
