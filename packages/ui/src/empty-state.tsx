import * as React from "react";

import { cn } from "@tutly/utils";

export { EmptyPage } from "./empty-page";
export { LoadError } from "./load-error";

export type EmptyThing =
  | "books"
  | "calendar"
  | "cup"
  | "hourglass"
  | "memo"
  | "party"
  | "speech";

/** A thing, a title, one sentence and at most one button. */
export function EmptyState({
  thing,
  title,
  children,
  action,
  className,
}: {
  thing: EmptyThing;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="panel"
      className={cn(
        "bg-panel rounded-box flex flex-wrap items-center gap-4 p-3.5 sm:flex-nowrap sm:px-5 sm:py-4.5",
        className,
      )}
    >
      <img
        src={`/figures/things/${thing}.webp`}
        alt=""
        width={56}
        height={56}
        loading="lazy"
        decoding="async"
        className="size-14 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-item">{title}</p>
        {children && (
          <p className="text-muted-foreground text-[0.90625rem] leading-snug">
            {children}
          </p>
        )}
      </div>
      {action && (
        <div className="w-full shrink-0 *:w-full sm:w-auto sm:*:w-auto">
          {action}
        </div>
      )}
    </div>
  );
}
