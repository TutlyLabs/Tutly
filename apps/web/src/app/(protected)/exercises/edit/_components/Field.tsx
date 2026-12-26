import { useId } from "react";

import { cn } from "@tutly/utils";

/** A name, the field and a quiet line below it. */
export function Field({
  label,
  note,
  isProblem,
  aside,
  children,
  className,
}: {
  label: string;
  note?: React.ReactNode;
  isProblem?: boolean;
  /** At the end of the line with the name. */
  aside?: React.ReactNode;
  children: (ids: { id: string; describedBy: string }) => React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div className={className}>
      <div className="mb-1.75 flex min-h-6 items-center justify-between gap-3">
        <label htmlFor={id} className="text-[0.90625rem] font-semibold">
          {label}
        </label>
        {aside}
      </div>
      {children({ id, describedBy: noteId })}
      <p
        id={noteId}
        role={isProblem ? "alert" : undefined}
        className={cn(
          "text-muted-foreground mt-1.5 text-[0.84375rem] empty:hidden",
          isProblem && "text-danger",
        )}
      >
        {note}
      </p>
    </div>
  );
}

export const AREA =
  "bg-panel focus-within:outline-foreground rounded-[0.875rem] outline-2 outline-transparent";

export const INPUT =
  "bg-panel border-transparent h-11 rounded-[0.875rem] px-3.5 dark:bg-panel";
