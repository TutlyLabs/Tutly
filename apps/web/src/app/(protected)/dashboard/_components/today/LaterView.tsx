import { AddLine } from "@/components/plan/AddLine";
import type { RowContext } from "@/components/plan/EntryRow";
import { OfflineNote } from "@/components/plan/Notes";
import type { Entry } from "@/lib/planner/entries";
import { laterOf } from "@/lib/planner/entries";
import { EmptyState } from "@tutly/ui/empty-state";
import { Section } from "@tutly/ui/section";

import { SortableRows } from "./SortableRows";

/** Todos without a day. */
export function LaterView({
  entries,
  context,
  leaving,
  isOffline,
}: {
  entries: readonly Entry[];
  context: RowContext;
  leaving: ReadonlySet<string>;
  isOffline: boolean;
}) {
  const later = laterOf(
    entries.map((entry) =>
      leaving.has(entry.id) ? { ...entry, doneAt: null } : entry,
    ),
    // A time belongs to a day.
  ).map((entry) => ({ ...entry, time: null }));
  return (
    <>
      <div className="max-md:hidden">
        <AddLine day={null} placeholder="Add a todo without a day" />
      </div>
      {isOffline && <OfflineNote />}
      <Section title="No day yet" className="mt-6.5 max-md:mt-4.5">
        {later.length > 0 ? (
          <SortableRows
            entries={later}
            day={null}
            context={context}
            leaving={leaving}
          />
        ) : (
          <EmptyState thing="memo" title="Nothing here">
            Ideas and things without a date wait here until you give them a day.
          </EmptyState>
        )}
      </Section>
    </>
  );
}
