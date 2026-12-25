import { Check, Clock, X } from "lucide-react";

import { cn } from "@tutly/utils";

export type Visit = "THERE" | "EARLY" | "AWAY";

/** The missed ones carry the weight: they are what staff look for. */
const SIGNS = {
  THERE: { icon: Check, words: "there", look: "bg-track text-success" },
  EARLY: {
    icon: Clock,
    words: "left early",
    look: "text-foreground inset-ring-foreground inset-ring-[1.5px]",
  },
  AWAY: {
    icon: X,
    words: "not there",
    look: "bg-foreground text-background",
  },
};

/** How the last classes went, the oldest first. */
export function LastClasses({
  visits,
  className,
}: {
  visits: readonly Visit[];
  className?: string;
}) {
  if (visits.length === 0) return null;
  return (
    <ul
      data-slot="last-classes"
      aria-label={`Last ${visits.length === 1 ? "class" : `${visits.length} classes`}`}
      className={cn("flex shrink-0 gap-1", className)}
    >
      {visits.map((visit, index) => {
        const { icon: Icon, words, look } = SIGNS[visit];
        return (
          <li
            key={index}
            className={cn(
              "grid size-5.5 place-items-center rounded-full",
              look,
            )}
          >
            <Icon aria-hidden className="size-3 stroke-3" />
            <span className="sr-only">{words}</span>
          </li>
        );
      })}
    </ul>
  );
}
