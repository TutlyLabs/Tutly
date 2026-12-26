import { useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";

import { useRefresh } from "@/hooks/use-refresh";
import { api } from "@/trpc/react";
import { Input } from "@tutly/ui/input";
import { cn } from "@tutly/utils";

const BUTTON =
  "text-muted-foreground hover:bg-soft hover:text-foreground relative cursor-pointer rounded-full transition-colors duration-150 after:absolute after:-inset-1.5";

/** The name of a week, with a pencil for those who run the course. */
export function WeekTitle({
  week,
  canRename,
  folded,
  className,
}: {
  week: { id: string; title: string };
  canRename: boolean;
  /** The name stands above already, so only a button to change it. */
  folded?: boolean;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const refresh = useRefresh();
  const rename = api.folders.updateFolder.useMutation({
    onSuccess: refresh,
    onError: () => toast.error("Could not rename the week. Try again."),
  });
  // Shown at once, until the course is loaded again.
  const title = rename.isPending ? rename.variables.title : week.title;

  if (editing) {
    return (
      <Input
        autoFocus
        aria-label={`New name for ${week.title}`}
        defaultValue={title}
        maxLength={100}
        className={cn("max-w-72 font-semibold", className)}
        onBlur={(event) => {
          setEditing(false);
          const next = event.currentTarget.value.trim();
          if (next && next !== week.title) {
            rename.mutate({ id: week.id, title: next });
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") event.currentTarget.value = week.title;
          if (event.key === "Escape" || event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
    );
  }
  if (folded) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={cn(
          BUTTON,
          "text-small inline-flex h-8 items-center gap-2 px-2.5 font-medium",
        )}
      >
        <Pencil className="size-3.5" aria-hidden />
        Rename {title}
      </button>
    );
  }
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <h2 className="text-section">{title}</h2>
      {canRename && (
        <button
          type="button"
          aria-label={`Rename ${title}`}
          onClick={() => setEditing(true)}
          className={cn(BUTTON, "grid size-8 place-items-center")}
        >
          <Pencil className="size-3.75" aria-hidden />
        </button>
      )}
    </div>
  );
}
