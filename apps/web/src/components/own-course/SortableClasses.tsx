import { GripVertical, X } from "lucide-react";

import { dropEntry, dropList, useDrag } from "@/components/plan/use-drag";
import { RowMark, Rows } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

export interface ClassDraft {
  key: string;
  title: string;
  /** Why it cannot be a class, or that its name is still looked up. */
  problem?: string;
}

/** The classes of a course that is being made, in the order to come. */
export function SortableClasses({
  classes,
  onMove,
  onRename,
  onRemove,
}: {
  classes: readonly ClassDraft[];
  onMove: (key: string, index: number) => void;
  onRename: (key: string, title: string) => void;
  onRemove: (key: string) => void;
}) {
  const drag = useDrag((key, spot) => onMove(key, spot.index));
  const { lifted } = drag;
  const others = classes.filter(({ key }) => key !== lifted?.id);
  const lineAt = (key: string) => {
    if (!lifted?.spot) return null;
    const { index } = lifted.spot;
    if (others[index]?.key === key) return "-top-px";
    const isLast = others[others.length - 1]?.key === key;
    return isLast && index === others.length ? "-bottom-px" : null;
  };
  return (
    <Rows {...dropList(null)}>
      {classes.map(({ key, title, problem }, index) => {
        const line = lineAt(key);
        return (
          <li
            key={key}
            {...dropEntry(key)}
            className={cn(
              "data-flying:bg-raised data-flying:shadow-float data-flying:rounded-item relative flex items-center gap-3 py-2 data-flying:list-none data-flying:border-0 data-flying:px-3 md:gap-3.5",
              lifted?.id === key && "opacity-40",
            )}
          >
            {line && (
              <span
                aria-hidden
                className={cn(
                  "bg-foreground absolute inset-x-0 z-10 h-0.5 rounded-full",
                  line,
                )}
              />
            )}
            <RowMark>{index + 1}</RowMark>
            <div className="min-w-0 flex-1">
              <input
                value={title}
                aria-label={`Name of class ${index + 1}`}
                placeholder={`Class ${index + 1}`}
                maxLength={200}
                onChange={(event) => onRename(key, event.target.value)}
                className="text-item placeholder:text-muted-foreground hover:bg-soft focus-visible:bg-soft focus-visible:outline-foreground -mx-2 w-[calc(100%+1rem)] truncate rounded-lg bg-transparent px-2 py-1.5 focus-visible:outline-2"
              />
              {problem && (
                <p className="text-muted-foreground text-small">{problem}</p>
              )}
            </div>
            <button
              type="button"
              aria-label={`Leave out ${title || `class ${index + 1}`}`}
              onClick={() => onRemove(key)}
              className="text-muted-foreground hover:text-foreground relative grid size-8 shrink-0 cursor-pointer place-items-center rounded-full after:absolute after:-inset-1.5"
            >
              <X className="size-4.5" aria-hidden />
            </button>
            <button
              type="button"
              aria-label={`Move ${title || `class ${index + 1}`}, with the arrow keys`}
              onPointerDown={(event) => {
                const entry =
                  event.currentTarget.closest<HTMLElement>("[data-entry]");
                if (event.pointerType === "touch" && entry)
                  drag.lift(event.nativeEvent, entry);
                else drag.onPointerDown(event);
              }}
              onKeyDown={(event) => {
                const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
                if (!by) return;
                event.preventDefault();
                onMove(
                  key,
                  Math.min(classes.length - 1, Math.max(0, index + by)),
                );
              }}
              className="text-muted-foreground hover:text-foreground relative grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-full after:absolute after:-inset-1.5"
            >
              <GripVertical className="size-4.5" aria-hidden />
            </button>
          </li>
        );
      })}
    </Rows>
  );
}
