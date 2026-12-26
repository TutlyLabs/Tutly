import * as React from "react";

import { cn } from "@tutly/utils";

import { Parts } from "./parts";

/** A list of things of one kind, straight on the page with lines between. */
export function Rows({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="rows"
      className={cn("divide-line divide-y", className)}
      {...props}
    />
  );
}

/** Title and facts, something in front, and actions behind. */
export function Row({
  lead,
  title,
  facts,
  below,
  className,
  children,
}: {
  /** A RowMark, a PersonAvatar or a logo. */
  lead?: React.ReactNode;
  title: React.ReactNode;
  /** A list, set apart by dots, or a sentence, which may take two lines. */
  facts?: React.ReactNode;
  /** One more line, such as what has no room at the side of a phone. */
  below?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <li
      data-slot="row"
      className={cn("flex items-center gap-3 py-3.25 md:gap-3.5", className)}
    >
      {lead}
      <div className="min-w-0 flex-1">
        <p className="text-item max-md:line-clamp-2 md:truncate">{title}</p>
        {typeof facts === "string" ? (
          <p className="text-muted-foreground text-small line-clamp-2">
            {facts}
          </p>
        ) : (
          facts && (
            <Parts className="text-muted-foreground text-small">{facts}</Parts>
          )
        )}
        {below}
      </div>
      {children}
    </li>
  );
}

/** The grey circle in front of a row: a class number or an icon. */
export function RowMark({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="row-mark"
      className={cn(
        "bg-soft text-muted-foreground grid size-10 shrink-0 place-items-center rounded-full text-[0.90625rem] font-semibold [&_svg]:size-4.75",
        className,
      )}
      {...props}
    />
  );
}
