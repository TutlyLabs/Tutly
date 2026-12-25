import * as React from "react";

import { cn } from "@tutly/utils";

/** Facts with a dot between them. The dot disappears at a line break. */
export function Parts({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("block overflow-hidden", className)}>
      {React.Children.toArray(children).map((part, index) => (
        <span
          key={index}
          className="relative -left-[0.95em] inline-block max-w-[calc(100%+0.95em)] truncate pl-[0.95em] align-bottom before:absolute before:left-[0.34em] before:content-['·']"
        >
          {index > 0 && <span className="sr-only">, </span>}
          {part}
        </span>
      ))}
    </span>
  );
}
