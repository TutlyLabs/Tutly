import { MoveSheet } from "@/components/plan/MoveMenu";
import { TodoDialog, TodoSheet } from "@/components/plan/TodoDetails";
import type { Entry } from "@/lib/planner/entries";
import { useIsMobile } from "@tutly/hooks";

export interface Opened {
  id: string;
  /** Everything about it, or only another day. */
  what: "details" | "move";
}

/** What lies over the list. On a phone it comes from the bottom. */
export function OpenEntry({
  opened,
  entries,
  toggle,
  onOpen,
  onClose,
}: {
  opened: Opened | null;
  entries: readonly Entry[];
  toggle: (entry: Entry) => void;
  onOpen: (opened: Opened) => void;
  onClose: () => void;
}) {
  const isPhone = useIsMobile();
  const entry = entries.find(({ id }) => id === opened?.id);
  if (!opened || !entry) return null;
  if (opened.what === "move")
    return <MoveSheet entry={entry} onClose={onClose} />;
  if (!entry.todo || entry.work) return null;
  const shared = {
    entry,
    todo: entry.todo,
    onToggle: toggle,
    onClose,
  };
  if (!isPhone) return <TodoDialog {...shared} />;
  return (
    <TodoSheet
      {...shared}
      onMove={() => onOpen({ id: entry.id, what: "move" })}
    />
  );
}
