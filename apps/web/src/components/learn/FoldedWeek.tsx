import { useState } from "react";
import { ChevronDown } from "lucide-react";

import type { Week } from "@/lib/weeks";
import { Rows } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

/** An older week on one line, which opens with a tap. */
export function FoldedWeek({
  week: { title, classes },
  children,
}: {
  week: Week<unknown>;
  /** The rows of its classes. */
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const count = classes.length;
  return (
    <div>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full cursor-pointer items-center gap-3.5 rounded-lg py-3.25 text-left"
        >
          <span className="text-item min-w-0 flex-1 truncate">{title}</span>
          <span className="text-muted-foreground text-small shrink-0">
            {count} {count === 1 ? "class" : "classes"}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "text-muted-foreground size-4.5 shrink-0 transition-transform duration-150",
              open && "rotate-180",
            )}
          />
        </button>
      </h2>
      {open && <Rows className="border-line border-t">{children}</Rows>}
    </div>
  );
}
