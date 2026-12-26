import { useState } from "react";
import { ChevronDown } from "lucide-react";

import { Ring } from "@/components/plan/Tick";
import type { Group } from "@/lib/planner/trackers";
import type { TrackerItem } from "@/lib/planner/types";
import { cn } from "@tutly/utils";

/** Parts of a list, folded. They open where they stand. */
export function GroupRows({
  groups,
  showTicks,
  children,
}: {
  groups: readonly Group[];
  showTicks?: boolean;
  /** One item of an open part. */
  children: (item: TrackerItem) => React.ReactNode;
}) {
  const [open, setOpen] = useState<ReadonlySet<string | null>>(new Set());
  const toggle = (name: string | null) =>
    setOpen((before) => {
      const after = new Set(before);
      if (!after.delete(name)) after.add(name);
      return after;
    });
  return (
    <ul className="divide-line border-line divide-y border-y">
      {groups.map(({ name, items, done }) => {
        const isOpen = open.has(name);
        const isDone = done === items.length;
        return (
          <li key={name}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggle(name)}
              className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-md py-2 text-left md:gap-3.5"
            >
              {showTicks && (
                <span className="grid w-10 place-items-center">
                  <Ring
                    isOn={isDone}
                    share={isDone ? 0 : done / items.length}
                    className="size-5"
                  />
                </span>
              )}
              <span
                className={cn(
                  "text-item min-w-0 flex-1 truncate",
                  showTicks && isDone && "text-muted-foreground font-medium",
                )}
              >
                {name ?? "Without a part"}
              </span>
              <span className="text-muted-foreground text-small">
                {done > 0 && !isDone
                  ? `${done} of ${items.length}`
                  : items.length}
              </span>
              <ChevronDown
                aria-hidden
                className={cn(
                  "text-muted-foreground mr-1.5 size-4.5 transition-transform duration-150",
                  isOpen && "rotate-180",
                )}
              />
            </button>
            {isOpen && (
              <ul className="divide-line border-line divide-y border-t">
                {items.map(children)}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
