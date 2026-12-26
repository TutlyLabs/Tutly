import { ArrowUpRight, Check } from "lucide-react";

import { Tick } from "@/components/plan/Tick";
import type { TrackerItem } from "@/lib/planner/types";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" };

/** One item of a list. Only the next one has a button. */
export function ItemRow({
  item: { title, link },
  when,
  detail,
  isNext,
  onToggle,
}: {
  item: TrackerItem;
  /** The day of its tick. */
  when: string | null;
  detail?: string;
  isNext?: boolean;
  onToggle?: () => void;
}) {
  const isDone = when !== null;
  return (
    <li
      className={cn(
        "flex items-center gap-3 md:gap-3.5",
        isDone ? "py-0.75" : isNext ? "py-1.75" : "py-1.25",
      )}
    >
      {onToggle && <Tick isOn={isDone} label={title} onChange={onToggle} />}
      <div className={cn("min-w-0 flex-1", !onToggle && "py-2.5")}>
        <p
          className={cn(
            "text-item line-clamp-3",
            isDone && "text-muted-foreground font-medium",
          )}
        >
          {title}
        </p>
        {isNext && detail && (
          <p className="text-muted-foreground text-small">{detail}</p>
        )}
      </div>
      {isDone ? (
        <span className="text-muted-foreground text-small shrink-0 md:mr-1.5">
          {when}
        </span>
      ) : isNext && link ? (
        <Button asChild className="max-md:h-9 max-md:px-4">
          <a href={link} {...NEW_TAB} aria-label={`Open ${title}`}>
            Open
          </a>
        </Button>
      ) : isNext && onToggle ? (
        <Button className="max-md:h-9 max-md:px-4" onClick={onToggle}>
          <Check />
          Done
        </Button>
      ) : (
        link && (
          <a
            href={link}
            {...NEW_TAB}
            aria-label={`Open ${title}`}
            className="text-muted-foreground hover:text-foreground relative mr-1.5 after:absolute after:-inset-3"
          >
            <ArrowUpRight className="size-4.5" aria-hidden />
          </a>
        )
      )}
    </li>
  );
}
